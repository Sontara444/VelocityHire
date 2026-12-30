'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  User, Mail, Shield, Bell, Globe, Lock,
  Save, CheckCircle, X, Building2, Clock,
  Calendar, Palette, ChevronRight, Users, Trash2,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { getUser, saveAuth, clearAuth } from '@/lib/auth'
import { formatPrefDate, saveAppearancePrefs } from '@/lib/preferences'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiPreferences {
  notifications?: {
    newApplication?: boolean
    assessmentComplete?: boolean
    interviewScheduled?: boolean
    candidateMessage?: boolean
    weeklyDigest?: boolean
    productUpdates?: boolean
  }
  inAppNotifications?: {
    stageChange?: boolean
    scoreAvailable?: boolean
    systemAnnouncements?: boolean
  }
  appearance?: {
    density?: 'comfortable' | 'compact'
    dateFormat?: 'MMM DD YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
    timezone?: string
    language?: string
  }
}

interface ApiUser {
  _id: string
  name: string
  email: string
  role: 'recruiter' | 'candidate' | 'admin'
  authProvider?: 'local' | 'google'
  avatar?: string
  preferences?: ApiPreferences
  lastLogin?: string
  isActive: boolean
  createdAt: string
  organizationId?: { _id: string; name: string } | null
}

interface ApiOrganization {
  _id: string
  name: string
  domain: string
  plan: string
  settings?: {
    aiEnabled: boolean
    assessmentsEnabled: boolean
    videoInterviewEnabled: boolean
    maxJobs?: number
    maxCandidatesPerMonth?: number
  }
  recruiterCount?: number
  jobCount?: number
}

interface OrgUsage {
  openJobs: number
  maxJobs: number
  monthlyCandidates: number
  maxCandidatesPerMonth: number
}

interface TeamMember {
  _id: string
  name: string
  email: string
  role: 'recruiter' | 'admin'
  isActive: boolean
  lastLogin?: string
  createdAt: string
}

type Tab = 'profile' | 'workspace' | 'notifications' | 'appearance'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string): string {
  return formatPrefDate(d)
}

function fmtRelative(d: string): string {
  const diff = Date.now() - new Date(d).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function nameInitials(name: string): string {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 cursor-pointer flex-shrink-0 ${
        checked ? 'bg-[#0F766E]' : 'bg-[#D1C9BB]'
      }`}
    >
      <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
    </button>
  )
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-xl shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E8E4DD]">
        <h2 className="text-sm font-semibold text-[#1C1C1C]">{title}</h2>
        {description && <p className="text-xs text-[#6B6B6B] mt-0.5">{description}</p>}
      </div>
      <div className="p-6">{children}</div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('profile')
  const [user, setUser] = useState<ApiUser | null>(null)
  const [loading, setLoading] = useState(true)

  // Profile form state
  const [editName, setEditName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSaved, setPwSaved] = useState(false)

  // Deactivate state
  const [deactivateConfirm, setDeactivateConfirm] = useState(false)
  const [deactivating, setDeactivating] = useState(false)

  // Notification preferences
  const [notifs, setNotifs] = useState({
    newApplication: true,
    assessmentComplete: true,
    interviewScheduled: true,
    candidateMessage: false,
    weeklyDigest: true,
    productUpdates: false,
  })

  // In-app notification toggles
  const [inAppNotifs, setInAppNotifs] = useState({
    stageChange: true,
    scoreAvailable: true,
    systemAnnouncements: false,
  })

  // Appearance
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable')
  const [dateFormat, setDateFormat] = useState<'MMM DD YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY'>('MMM DD YYYY')
  const [timezone, setTimezone] = useState('UTC (GMT+0)')
  const [language, setLanguage] = useState('English (US)')
  const [prefSaving, setPrefSaving] = useState(false)
  const [prefSavedMsg, setPrefSavedMsg] = useState('')

  // Workspace & Team state
  const [org, setOrg] = useState<ApiOrganization | null>(null)
  const [orgUsage, setOrgUsage] = useState<OrgUsage | null>(null)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [orgName, setOrgName] = useState('')
  const [orgDomain, setOrgDomain] = useState('')
  const [orgAiEnabled, setOrgAiEnabled] = useState(true)
  const [orgAssessEnabled, setOrgAssessEnabled] = useState(true)
  const [orgSaving, setOrgSaving] = useState(false)
  const [orgMsg, setOrgMsg] = useState('')
  const [orgError, setOrgError] = useState('')

  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'recruiter' | 'admin'>('recruiter')
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [inviteSuccess, setInviteSuccess] = useState('')
  const [devInviteUrl, setDevInviteUrl] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)

  const loadWorkspace = useCallback(() => {
    apiFetch<{ success: boolean; data: { organization: ApiOrganization; members: TeamMember[]; usage?: OrgUsage } }>('/api/organization')
      .then(res => {
        const o = res.data.organization
        setOrg(o)
        setOrgUsage(res.data.usage ?? null)
        setMembers(res.data.members)
        setOrgName(o.name)
        setOrgDomain(o.domain)
        setOrgAiEnabled(o.settings?.aiEnabled ?? true)
        setOrgAssessEnabled(o.settings?.assessmentsEnabled ?? true)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    apiFetch<{ success: boolean; user: ApiUser }>('/api/auth/me')
      .then(r => {
        setUser(r.user)
        setEditName(r.user.name)
        const p = r.user.preferences
        if (p?.notifications) setNotifs(prev => ({ ...prev, ...p.notifications }))
        if (p?.inAppNotifications) setInAppNotifs(prev => ({ ...prev, ...p.inAppNotifications }))
        if (p?.appearance?.density) setDensity(p.appearance.density)
        if (p?.appearance?.dateFormat) setDateFormat(p.appearance.dateFormat)
        if (p?.appearance?.timezone) setTimezone(p.appearance.timezone)
        if (p?.appearance?.language) setLanguage(p.appearance.language)
        if (p?.appearance) saveAppearancePrefs(p.appearance)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
    loadWorkspace()
  }, [loadWorkspace])

  const handleSaveProfile = async () => {
    if (!editName.trim() || editName.trim().length < 2) {
      setSaveError('Name must be at least 2 characters')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const res = await apiFetch<{ success: boolean; user: ApiUser }>('/api/auth/me', {
        method: 'PUT',
        body: JSON.stringify({ name: editName.trim() }),
      })
      setUser(res.user)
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
      setUser(prev => (prev ? { ...prev, authProvider: 'local' } : prev))
      setPwSaved(true)
      setTimeout(() => setPwSaved(false), 3000)
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Failed to update password')
    } finally {
      setPwSaving(false)
    }
  }

  const handleDeactivate = async () => {
    setDeactivating(true)
    try {
      await apiFetch('/api/auth/deactivate', { method: 'POST' })
      clearAuth()
      router.push('/login')
    } finally {
      setDeactivating(false)
    }
  }

  const handleSavePreferences = async (scope: 'notifications' | 'appearance') => {
    setPrefSaving(true)
    setPrefSavedMsg('')
    try {
      const payload: ApiPreferences =
        scope === 'notifications'
          ? { notifications: notifs, inAppNotifications: inAppNotifs }
          : { appearance: { density, dateFormat, timezone, language } }
      const res = await apiFetch<{ success: boolean; user: ApiUser }>('/api/auth/me', {
        method: 'PUT',
        body: JSON.stringify({ preferences: payload }),
      })
      setUser(res.user)
      if (scope === 'appearance') {
        saveAppearancePrefs({ density, dateFormat, timezone, language })
      }
      setPrefSavedMsg(scope === 'notifications' ? 'Notification preferences saved' : 'Appearance preferences saved')
      setTimeout(() => setPrefSavedMsg(''), 3000)
    } finally {
      setPrefSaving(false)
    }
  }

  const handleSaveWorkspace = async () => {
    setOrgError('')
    setOrgMsg('')
    if (orgName.trim().length < 2) {
      setOrgError('Organization name must be at least 2 characters.')
      return
    }
    setOrgSaving(true)
    try {
      const res = await apiFetch<{ success: boolean; data: ApiOrganization }>('/api/organization', {
        method: 'PUT',
        body: JSON.stringify({
          name: orgName.trim(),
          domain: orgDomain.trim().toLowerCase(),
          settings: {
            aiEnabled: orgAiEnabled,
            assessmentsEnabled: orgAssessEnabled,
          },
        }),
      })
      setOrg(res.data)
      setUser(prev => prev ? { ...prev, organizationId: { _id: res.data._id, name: res.data.name } } : prev)
      setOrgMsg('Workspace settings updated')
      setTimeout(() => setOrgMsg(''), 3000)
    } catch (e) {
      setOrgError(e instanceof Error ? e.message : 'Failed to update workspace')
    } finally {
      setOrgSaving(false)
    }
  }

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault()
    setInviteError('')
    setInviteSuccess('')
    setDevInviteUrl('')
    if (inviteName.trim().length < 2 || !inviteEmail.trim()) {
      setInviteError('Please enter teammate name and email.')
      return
    }
    setInviting(true)
    try {
      const res = await apiFetch<{
        success: boolean
        data: { member: TeamMember; emailSent: boolean; devInviteUrl?: string }
      }>('/api/organization/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: inviteName.trim(),
          email: inviteEmail.trim(),
          role: inviteRole,
        }),
      })
      setMembers(prev => [...prev, res.data.member])
      setInviteName('')
      setInviteEmail('')
      setInviteSuccess(
        res.data.emailSent
          ? `Invitation email sent to ${res.data.member.email}`
          : `${res.data.member.name} added to workspace`
      )
      if (res.data.devInviteUrl) setDevInviteUrl(res.data.devInviteUrl)
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Failed to invite teammate')
    } finally {
      setInviting(false)
    }
  }

  const handleRemoveMember = async (id: string) => {
    setRemovingId(id)
    try {
      await apiFetch(`/api/organization/members/${id}`, { method: 'DELETE' })
      setMembers(prev => prev.filter(m => m._id !== id))
    } catch {
      // Non-fatal
    } finally {
      setRemovingId(null)
    }
  }

  const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'profile',       label: 'Profile',          icon: User  },
    { key: 'workspace',     label: 'Workspace & Team', icon: Building2 },
    { key: 'notifications', label: 'Notifications',    icon: Bell  },
    { key: 'appearance',    label: 'Appearance',       icon: Palette },
  ]

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Settings</h1>
        <p className="text-sm text-[#6B6B6B] mt-1">Manage your account preferences and configuration</p>
      </div>

      <div className="flex gap-6 items-start">
        {/* Sidebar */}
        <div className="w-52 flex-shrink-0">
          <nav className="bg-white border border-[#E8E4DD] rounded-xl shadow-sm overflow-hidden">
            {TABS.map(t => {
              const Icon = t.icon
              return (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors duration-150 cursor-pointer border-b border-[#E8E4DD] last:border-0 ${
                    tab === t.key
                      ? 'bg-[#F0FDFA] text-[#0F766E]'
                      : 'text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF]'
                  }`}>
                  <Icon size={15} strokeWidth={1.5} />
                  {t.label}
                  {tab === t.key && <ChevronRight size={13} strokeWidth={1.5} className="ml-auto" />}
                </button>
              )
            })}
          </nav>

          {/* Account card */}
          {!loading && user && (
            <div className="mt-4 bg-white border border-[#E8E4DD] rounded-xl p-4 shadow-sm">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                  {nameInitials(user.name)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1C1C] truncate">{user.name}</p>
                  <p className="text-[10px] text-[#6B6B6B] capitalize">{user.role}</p>
                </div>
              </div>
              <div className="space-y-1.5 text-[10px] text-[#9CA3AF]">
                {user.lastLogin && (
                  <div className="flex items-center gap-1.5">
                    <Clock size={10} strokeWidth={1.5} />Last login: {fmtRelative(user.lastLogin)}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Calendar size={10} strokeWidth={1.5} />Joined: {fmtDate(user.createdAt)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0 space-y-4">

          {/* ── Profile tab ─────────────────────────────────────────────────── */}
          {tab === 'profile' && (
            <>
              <Section title="Personal Information" description="Update your name and account details">
                {loading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-14 rounded-lg" />
                    <Skeleton className="h-14 rounded-lg" />
                    <Skeleton className="h-14 rounded-lg" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Avatar row */}
                    <div className="flex items-center gap-4 pb-4 border-b border-[#F5F3EF]">
                      <div className="w-16 h-16 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xl font-bold flex-shrink-0">
                        {user ? nameInitials(user.name) : '—'}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1C]">{user?.name}</p>
                        <p className="text-xs text-[#6B6B6B] mt-0.5 capitalize">{user?.role}</p>
                        <p className="text-[10px] text-[#9CA3AF] mt-1">Avatar initials are auto-generated from your name</p>
                      </div>
                    </div>

                    {/* Name */}
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                        <User size={11} strokeWidth={1.5} />Full Name
                      </label>
                      <input
                        value={editName}
                        onChange={e => { setEditName(e.target.value); setSaveError('') }}
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                        placeholder="Your full name"
                      />
                    </div>

                    {/* Email — read only */}
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                        <Mail size={11} strokeWidth={1.5} />Email Address
                      </label>
                      <div className="flex items-center gap-2 bg-[#F5F3EF] border border-[#E8E4DD] rounded-lg px-3 py-2.5">
                        <span className="text-sm text-[#1C1C1C] flex-1">{user?.email}</span>
                        <span className="text-[10px] text-[#9CA3AF]">Read-only</span>
                      </div>
                    </div>

                    {/* Role */}
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                        <Shield size={11} strokeWidth={1.5} />Role
                      </label>
                      <div className="flex items-center gap-2 bg-[#F5F3EF] border border-[#E8E4DD] rounded-lg px-3 py-2.5">
                        <span className="text-sm text-[#1C1C1C] capitalize flex-1">{user?.role}</span>
                        <span className="text-[10px] text-[#9CA3AF]">Assigned by platform</span>
                      </div>
                    </div>

                    {/* Organization */}
                    {user?.organizationId && (
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                          <Building2 size={11} strokeWidth={1.5} />Organization
                        </label>
                        <div className="flex items-center gap-2 bg-[#F5F3EF] border border-[#E8E4DD] rounded-lg px-3 py-2.5">
                          <span className="text-sm text-[#1C1C1C] flex-1">{user.organizationId.name}</span>
                        </div>
                      </div>
                    )}

                    {saveError && (
                      <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 rounded-lg text-xs">
                        <X size={13} strokeWidth={1.5} className="flex-shrink-0" />{saveError}
                      </div>
                    )}

                    {saved && (
                      <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                        <CheckCircle size={13} strokeWidth={1.5} className="flex-shrink-0" />Profile saved successfully
                      </div>
                    )}

                    <button
                      onClick={handleSaveProfile}
                      disabled={saving || !editName.trim() || editName.trim() === user?.name}
                      className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {saving ? (
                        <><div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />Saving…</>
                      ) : (
                        <><Save size={14} strokeWidth={1.5} />Save Changes</>
                      )}
                    </button>
                  </div>
                )}
              </Section>

              <Section
                title="Password & Security"
                description={
                  isGoogleOnly
                    ? 'Signed in with Google — set a local password if you also want to sign in with email'
                    : 'Keep your account secure'
                }
              >
                <div className="space-y-3">
                  <div className={`grid grid-cols-1 ${isGoogleOnly ? '' : 'sm:grid-cols-2'} gap-3`}>
                    {!isGoogleOnly && (
                      <div>
                        <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Current Password</label>
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={e => setCurrentPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">New Password</label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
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
                    className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Lock size={12} strokeWidth={1.5} />
                    {pwSaving ? 'Updating…' : isGoogleOnly ? 'Set Password' : 'Update Password'}
                  </button>
                </div>
              </Section>

              <Section title="Danger Zone" description="Irreversible account actions">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#1C1C1C]">Deactivate Account</p>
                    <p className="text-xs text-[#6B6B6B] mt-0.5">Temporarily disable your account and sign out.</p>
                  </div>
                  {!deactivateConfirm ? (
                    <button
                      onClick={() => setDeactivateConfirm(true)}
                      className="flex-shrink-0 border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs px-3 py-1.5 rounded-lg cursor-pointer font-medium"
                    >
                      Deactivate
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button onClick={() => setDeactivateConfirm(false)}
                        className="text-xs text-[#6B6B6B] px-2.5 py-1.5 rounded-lg border border-[#E8E4DD] cursor-pointer">Cancel</button>
                      <button onClick={handleDeactivate} disabled={deactivating}
                        className="text-xs bg-[#DC2626] text-white px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50 font-medium">
                        {deactivating ? 'Deactivating…' : 'Confirm Deactivate'}
                      </button>
                    </div>
                  )}
                </div>
              </Section>
            </>
          )}

          {/* ── Workspace & Team tab ────────────────────────────────────────── */}
          {tab === 'workspace' && (
            <>
              <Section title="Company Workspace" description="Update your organization name, domain, and AI modules">
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                        Organization Name
                      </label>
                      <input
                        value={orgName}
                        onChange={e => setOrgName(e.target.value)}
                        placeholder="Acme Recruiting"
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                        Workspace Domain
                      </label>
                      <input
                        value={orgDomain}
                        onChange={e => setOrgDomain(e.target.value)}
                        placeholder="acme-inc"
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  {org && (
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-[#6B6B6B] bg-[#FAF8F5] border border-[#E8E4DD] rounded-lg px-3.5 py-2.5">
                      <span>Plan: <strong className="text-[#1C1C1C] capitalize">{org.plan}</strong></span>
                      <span>·</span>
                      <span>Team members: <strong className="text-[#1C1C1C]">{members.length}</strong></span>
                      {orgUsage && (
                        <>
                          <span>·</span>
                          <span>Open jobs: <strong className="text-[#1C1C1C]">{orgUsage.openJobs} / {orgUsage.maxJobs}</strong></span>
                          <span>·</span>
                          <span>Monthly applicants: <strong className="text-[#1C1C1C]">{orgUsage.monthlyCandidates} / {orgUsage.maxCandidatesPerMonth}</strong></span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="divide-y divide-[#F5F3EF] pt-1">
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1C]">AI Screening &amp; Ranking</p>
                        <p className="text-xs text-[#6B6B6B]">Enable automated AI resume analysis and candidate ranking</p>
                      </div>
                      <Toggle checked={orgAiEnabled} onChange={setOrgAiEnabled} />
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1C]">Skill Assessments</p>
                        <p className="text-xs text-[#6B6B6B]">Allow recruiters to generate and assign assessments</p>
                      </div>
                      <Toggle checked={orgAssessEnabled} onChange={setOrgAssessEnabled} />
                    </div>
                  </div>

                  {orgError && (
                    <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 rounded-lg text-xs">
                      <X size={13} />{orgError}
                    </div>
                  )}
                  {orgMsg && (
                    <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                      <CheckCircle size={13} />{orgMsg}
                    </div>
                  )}

                  <button
                    onClick={handleSaveWorkspace}
                    disabled={orgSaving}
                    className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Save size={14} strokeWidth={1.5} />
                    {orgSaving ? 'Saving…' : 'Save Workspace'}
                  </button>
                </div>
              </Section>

              <Section title="Invite Team Member" description="Add a recruiter or admin to collaborate on the same jobs and candidates">
                <form onSubmit={handleInviteMember} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Full Name</label>
                      <input
                        value={inviteName}
                        onChange={e => setInviteName(e.target.value)}
                        placeholder="Priya Sharma"
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Work Email</label>
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={e => setInviteEmail(e.target.value)}
                        placeholder="priya@company.com"
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">Role</label>
                      <select
                        value={inviteRole}
                        onChange={e => setInviteRole(e.target.value as 'recruiter' | 'admin')}
                        className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] cursor-pointer"
                      >
                        <option value="recruiter">Recruiter</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                  </div>

                  {inviteError && (
                    <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 rounded-lg text-xs">
                      <X size={13} />{inviteError}
                    </div>
                  )}
                  {inviteSuccess && (
                    <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-[#16A34A] font-medium">
                        <CheckCircle size={13} />{inviteSuccess}
                      </div>
                      {devInviteUrl && (
                        <p className="text-[11px] text-[#6B6B6B] break-all">
                          Invite link (no Resend key configured):{' '}
                          <a href={devInviteUrl} target="_blank" rel="noreferrer" className="text-[#0F766E] font-medium hover:underline">
                            {devInviteUrl}
                          </a>
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={inviting}
                    className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                  >
                    <Users size={14} strokeWidth={1.5} />
                    {inviting ? 'Inviting…' : 'Invite Member'}
                  </button>
                </form>
              </Section>

              <Section title={`Team Members (${members.length})`} description="People with access to this recruiting workspace">
                {members.length === 0 ? (
                  <p className="text-xs text-[#9CA3AF]">No team members found.</p>
                ) : (
                  <div className="divide-y divide-[#F5F3EF]">
                    {members.map(m => {
                      const isSelf = m._id === user?._id
                      return (
                        <div key={m._id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">
                              {nameInitials(m.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium text-[#1C1C1C] truncate">{m.name}</p>
                                {isSelf && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F0FDFA] text-[#0F766E] font-medium">You</span>
                                )}
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F5F3EF] text-[#6B6B6B] capitalize">{m.role}</span>
                              </div>
                              <p className="text-xs text-[#6B6B6B] truncate">{m.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <span className="text-[11px] text-[#9CA3AF] hidden sm:inline">
                              Joined {fmtDate(m.createdAt)}
                            </span>
                            {!isSelf && (
                              <button
                                onClick={() => handleRemoveMember(m._id)}
                                disabled={removingId === m._id}
                                className="flex items-center gap-1 text-xs text-[#DC2626] hover:bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 size={12} />
                                {removingId === m._id ? 'Removing…' : 'Remove'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </Section>
            </>
          )}

          {/* ── Notifications tab ───────────────────────────────────────────── */}
          {tab === 'notifications' && (
            <>
              <Section title="Email Notifications" description="Choose which events trigger email alerts">
                <div className="space-y-0 divide-y divide-[#F5F3EF]">
                  {[
                    { key: 'newApplication',      label: 'New Application',      desc: 'When a candidate applies to one of your jobs' },
                    { key: 'assessmentComplete',  label: 'Assessment Complete',  desc: 'When a candidate finishes an assessment' },
                    { key: 'interviewScheduled',  label: 'Interview Activity',   desc: 'When a candidate completes an interview' },
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between py-3.5 gap-4 first:pt-0 last:pb-0">
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1C]">{item.label}</p>
                        <p className="text-xs text-[#6B6B6B] mt-0.5">{item.desc}</p>
                      </div>
                      <Toggle
                        checked={notifs[item.key as keyof typeof notifs]}
                        onChange={v => setNotifs(prev => ({ ...prev, [item.key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="In-App Notifications" description="Control real-time alerts inside the dashboard">
                <div className="space-y-0 divide-y divide-[#F5F3EF]">
                  {[
                    { key: 'stageChange' as const,    label: 'Stage Change Alerts', desc: 'Alert when a candidate changes pipeline stage' },
                    { key: 'scoreAvailable' as const, label: 'Score Available',     desc: 'Alert when AI screening or interview scores are ready' },
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between py-3.5 gap-4 first:pt-0 last:pb-0">
                      <div>
                        <p className="text-sm font-medium text-[#1C1C1C]">{item.label}</p>
                        <p className="text-xs text-[#6B6B6B] mt-0.5">{item.desc}</p>
                      </div>
                      <Toggle
                        checked={inAppNotifs[item.key]}
                        onChange={v => setInAppNotifs(prev => ({ ...prev, [item.key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </Section>

              {prefSavedMsg && tab === 'notifications' && (
                <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                  <CheckCircle size={13} strokeWidth={1.5} />{prefSavedMsg}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => handleSavePreferences('notifications')}
                  disabled={prefSaving}
                  className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                >
                  <Save size={14} strokeWidth={1.5} />{prefSaving ? 'Saving…' : 'Save Preferences'}
                </button>
              </div>
            </>
          )}

          {/* ── Appearance tab ──────────────────────────────────────────────── */}
          {tab === 'appearance' && (
            <>
              <Section title="Display Density" description="Choose how compact the interface feels">
                <div className="grid grid-cols-2 gap-3">
                  {([['comfortable', 'Comfortable', 'More spacing, easier to scan'], ['compact', 'Compact', 'Denser layout, more content visible']] as const).map(([val, label, desc]) => (
                    <button key={val} onClick={() => setDensity(val)}
                      className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                        density === val
                          ? 'border-[#0F766E] bg-[#F0FDFA]'
                          : 'border-[#E8E4DD] hover:border-[#D1C9BB] bg-white'
                      }`}>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-medium text-[#1C1C1C]">{label}</p>
                        {density === val && <CheckCircle size={14} strokeWidth={1.5} className="text-[#0F766E]" />}
                      </div>
                      <p className="text-xs text-[#6B6B6B]">{desc}</p>
                      <div className={`mt-3 space-y-1 ${val === 'compact' ? 'space-y-0.5' : 'space-y-1.5'}`}>
                        {[1, 2, 3].map(i => (
                          <div key={i} className="bg-[#E8E4DD] rounded h-2" style={{ width: `${70 - i * 10}%` }} />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </Section>

              <Section title="Date Format" description="How dates are displayed across the dashboard">
                <div className="space-y-2">
                  {([['MMM DD YYYY', 'Jun 22, 2026'], ['DD/MM/YYYY', '22/06/2026'], ['MM/DD/YYYY', '06/22/2026']] as const).map(([fmt, example]) => (
                    <button key={fmt} onClick={() => setDateFormat(fmt)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-all cursor-pointer ${
                        dateFormat === fmt
                          ? 'border-[#0F766E] bg-[#F0FDFA]'
                          : 'border-[#E8E4DD] hover:border-[#D1C9BB] bg-white'
                      }`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 ${dateFormat === fmt ? 'border-[#0F766E] bg-[#0F766E]' : 'border-[#D1C9BB]'}`} />
                        <span className="text-sm text-[#1C1C1C]">{fmt}</span>
                      </div>
                      <span className="text-xs text-[#6B6B6B]">{example}</span>
                    </button>
                  ))}
                </div>
              </Section>

              <Section title="Timezone & Language">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                      <Globe size={11} strokeWidth={1.5} />Timezone
                    </label>
                    <select value={timezone} onChange={e => setTimezone(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors cursor-pointer appearance-none">
                      <option>UTC (GMT+0)</option>
                      <option>US/Eastern (GMT-5)</option>
                      <option>US/Pacific (GMT-8)</option>
                      <option>Asia/Kolkata (GMT+5:30)</option>
                      <option>Europe/London (GMT+0)</option>
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mb-1.5">
                      <Globe size={11} strokeWidth={1.5} />Language
                    </label>
                    <select value={language} onChange={e => setLanguage(e.target.value)}
                      className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors cursor-pointer appearance-none">
                      <option>English (US)</option>
                      <option>English (UK)</option>
                    </select>
                  </div>
                </div>
              </Section>

              {prefSavedMsg && tab === 'appearance' && (
                <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] px-3 py-2 rounded-lg text-xs">
                  <CheckCircle size={13} strokeWidth={1.5} />{prefSavedMsg}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => handleSavePreferences('appearance')}
                  disabled={prefSaving}
                  className="flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
                >
                  <Save size={14} strokeWidth={1.5} />{prefSaving ? 'Saving…' : 'Save Preferences'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
