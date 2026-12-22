'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Users, Briefcase, ClipboardCheck, Video, BarChart3,
  Settings, Zap, Bell, Search, ChevronDown, LogOut,
} from 'lucide-react'
import { getUser, getToken, clearAuth, type AuthUser } from '@/lib/auth'
import { apiFetch } from '@/lib/api'

const NAV_ITEMS = [
  { label: 'Overview',    href: '/dashboard',             icon: LayoutDashboard },
  { label: 'Candidates',  href: '/dashboard/candidates',  icon: Users           },
  { label: 'Jobs',        href: '/dashboard/jobs',        icon: Briefcase       },
  { label: 'Assessments', href: '/dashboard/assessments', icon: ClipboardCheck  },
  { label: 'Interviews',  href: '/dashboard/interviews',  icon: Video           },
  { label: 'Analytics',   href: '/dashboard/analytics',   icon: BarChart3       },
  { label: 'Settings',    href: '/dashboard/settings',    icon: Settings        },
]

function initials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
}

interface DashboardLayoutProps {
  children: React.ReactNode
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const pathname = usePathname()
  const router   = useRouter()
  const [searchValue, setSearchValue] = useState('')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authorized, setAuthorized] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [recentApps, setRecentApps] = useState<Array<{
    _id: string
    candidateId: { name: string } | null
    jobId: { title: string } | null
    stage: string
    createdAt: string
  }>>([])

  useEffect(() => {
    const token = getToken()
    const storedUser = getUser()
    if (!token || !storedUser) {
      clearAuth()
      router.replace('/login')
      return
    }
    if (storedUser.role === 'candidate') {
      router.replace('/candidate')
      return
    }
    setUser(storedUser)
    setAuthorized(true)
  }, [router])

  const handleToggleNotifications = () => {
    const next = !notifOpen
    setNotifOpen(next)
    if (next && recentApps.length === 0) {
      apiFetch<{ success: boolean; data: typeof recentApps }>('/api/candidates?limit=5&sort=-createdAt')
        .then(r => setRecentApps(r.data))
        .catch(() => {})
    }
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchValue.trim()
    router.push(q ? `/dashboard/candidates?q=${encodeURIComponent(q)}` : '/dashboard/candidates')
  }

  const handleSignOut = () => {
    clearAuth()
    router.push('/login')
  }

  const displayName = user?.name ?? 'Recruiter'
  const displayInitials = user?.name ? initials(user.name) : 'R'

  if (!authorized) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAF8F5]">
        <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF8F5]">
      {/* SIDEBAR */}
      <aside className="w-[220px] flex-shrink-0 bg-white border-r border-[#E8E4DD] flex flex-col">
        {/* Logo */}
        <div className="h-14 flex items-center px-5 border-b border-[#E8E4DD] flex-shrink-0">
          <Link href="/" className="flex items-center gap-2 hover:opacity-85 transition-opacity cursor-pointer">
            <div className="w-7 h-7 bg-[#0F766E] rounded-lg flex items-center justify-center flex-shrink-0">
              <Zap size={14} strokeWidth={1.5} className="text-white" />
            </div>
            <span className="text-sm font-semibold text-[#1C1C1C] tracking-tight">VelocityHire</span>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(item => {
            const Icon     = item.icon
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors duration-150 cursor-pointer',
                  isActive
                    ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                    : 'text-[#6B6B6B] hover:bg-[#F5F3EF] hover:text-[#1C1C1C]',
                ].join(' ')}
              >
                <Icon size={16} strokeWidth={1.5} className="flex-shrink-0" />
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* User */}
        <div className="px-3 py-3 border-t border-[#E8E4DD] flex-shrink-0 relative">
          <button
            onClick={() => setUserMenuOpen(p => !p)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#F5F3EF] cursor-pointer transition-colors duration-150"
          >
            <div className="w-7 h-7 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
              {displayInitials}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <p className="text-xs font-medium text-[#1C1C1C] truncate">{displayName}</p>
              <p className="text-[10px] text-[#6B6B6B] truncate">Recruiter</p>
            </div>
            <ChevronDown
              size={12}
              strokeWidth={1.5}
              className={['text-[#6B6B6B] flex-shrink-0 transition-transform duration-150', userMenuOpen ? 'rotate-180' : ''].join(' ')}
            />
          </button>

          {userMenuOpen && (
            <div className="absolute bottom-full left-3 right-3 mb-1 bg-white border border-[#E8E4DD] rounded-xl shadow-sm overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E8E4DD]">
                <p className="text-xs font-medium text-[#1C1C1C] truncate">{displayName}</p>
                <p className="text-[10px] text-[#6B6B6B] truncate">{user?.email ?? ''}</p>
              </div>
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#DC2626] hover:bg-[#F5F3EF] transition-colors duration-150 cursor-pointer"
              >
                <LogOut size={14} strokeWidth={1.5} />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-14 bg-white border-b border-[#E8E4DD] flex items-center justify-between px-6 flex-shrink-0">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 bg-[#F5F3EF] border border-[#E8E4DD] rounded-lg px-3 py-1.5 w-64 focus-within:ring-2 focus-within:ring-[#0F766E]/20 focus-within:border-[#0F766E] transition-all duration-150"
          >
            <Search size={14} strokeWidth={1.5} className="text-[#6B6B6B] flex-shrink-0" />
            <input
              type="text"
              placeholder="Search candidates, jobs..."
              value={searchValue}
              onChange={e => setSearchValue(e.target.value)}
              className="bg-transparent text-sm text-[#1C1C1C] placeholder-[#9CA3AF] outline-none w-full"
            />
          </form>
          <div className="flex items-center gap-2 relative">
            <button
              onClick={handleToggleNotifications}
              className="relative w-8 h-8 rounded-lg hover:bg-[#F5F3EF] flex items-center justify-center text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors duration-150 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell size={16} strokeWidth={1.5} />
            </button>
            {notifOpen && (
              <div className="absolute right-10 top-full mt-2 w-72 bg-white border border-[#E8E4DD] rounded-xl shadow-lg z-50 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E8E4DD] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1C1C]">Recent Pipeline Activity</span>
                  <button onClick={() => setNotifOpen(false)} className="text-[11px] text-[#6B6B6B] hover:text-[#1C1C1C] cursor-pointer">Close</button>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-[#F5F3EF]">
                  {recentApps.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-[#9CA3AF] text-center">No recent activity</p>
                  ) : recentApps.map(app => (
                    <Link
                      key={app._id}
                      href={`/dashboard/candidates/${app._id}`}
                      onClick={() => setNotifOpen(false)}
                      className="block px-4 py-2.5 hover:bg-[#FAF8F5] transition-colors"
                    >
                      <p className="text-xs text-[#1C1C1C] font-medium truncate">{app.candidateId?.name ?? 'Candidate'}</p>
                      <p className="text-[11px] text-[#6B6B6B] truncate">
                        {app.jobId?.title ?? 'Role'} · <span className="capitalize">{app.stage}</span>
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <Link
              href="/dashboard/settings"
              title="Settings"
              className="w-8 h-8 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity duration-150"
            >
              {displayInitials}
            </Link>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
