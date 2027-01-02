'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Users, Briefcase, ClipboardCheck, Video, BarChart3,
  Settings, Zap, Bell, Search, ChevronDown, LogOut, Menu, X,
} from 'lucide-react'
import { getUser, getToken, clearAuth, saveAuth, AUTH_CHANGE_EVENT, type AuthUser } from '@/lib/auth'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { useClickOutside } from '@/lib/useClickOutside'
import { applyAppearanceToDom, loadAppearancePrefs, saveAppearancePrefs, type AppearancePrefs } from '@/lib/preferences'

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
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const closeUserMenu = useCallback(() => setUserMenuOpen(false), [])
  const closeNotif = useCallback(() => setNotifOpen(false), [])
  useClickOutside(userMenuRef, closeUserMenu, userMenuOpen)
  useClickOutside(notifRef, closeNotif, notifOpen)
  const [notifications, setNotifications] = useState<Array<{
    _id: string
    type: string
    title: string
    message: string
    link?: string
    read: boolean
    createdAt: string
  }>>([])
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    const token = getToken()
    const storedUser = getUser()
    if (!token || !storedUser) {
      clearAuth()
      router.replace('/login')
      return
    }
    if (storedUser.role !== 'recruiter' && storedUser.role !== 'admin') {
      router.replace('/candidate')
      return
    }
    setUser(storedUser)
    setAuthorized(true)
    applyAppearanceToDom(loadAppearancePrefs())

    const syncUser = () => setUser(getUser())
    window.addEventListener(AUTH_CHANGE_EVENT, syncUser)
    window.addEventListener('storage', syncUser)
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser)
      window.removeEventListener('storage', syncUser)
    }
  }, [router])

  useEffect(() => {
    if (!authorized) return
    apiFetch<{
      success: boolean
      user?: {
        _id: string
        name: string
        email: string
        role: 'recruiter' | 'candidate' | 'admin'
        organizationId?: { _id?: string } | string | null
        preferences?: { appearance?: AppearancePrefs }
      }
    }>('/api/auth/me')
      .then(res => {
        if (res.user && res.user.role !== 'recruiter' && res.user.role !== 'admin') {
          const token = getToken()
          if (token) {
            const orgId =
              res.user.organizationId && typeof res.user.organizationId === 'object'
                ? res.user.organizationId._id
                : (res.user.organizationId ?? undefined)
            saveAuth(token, {
              id: res.user._id,
              name: res.user.name,
              email: res.user.email,
              role: res.user.role,
              organizationId: orgId,
            })
          }
          router.replace('/candidate')
          return
        }
        const appearance = res.user?.preferences?.appearance
        if (appearance) saveAppearancePrefs(appearance)
      })
      .catch(() => {})
  }, [authorized, router])

  const refreshNotifications = useCallback(() => {
    apiFetch<{ success: boolean; data: typeof notifications; unreadCount: number }>('/api/notifications?limit=15')
      .then(res => {
        setNotifications(res.data)
        setUnreadCount(res.unreadCount)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!authorized) return
    refreshNotifications()
  }, [authorized, refreshNotifications])

  useAutoRefresh(refreshNotifications, authorized, 20000)

  const handleToggleNotifications = () => {
    const next = !notifOpen
    setNotifOpen(next)
    if (next) refreshNotifications()
  }

  const handleMarkNotificationRead = (id: string, wasRead: boolean) => {
    setNotifOpen(false)
    if (wasRead) return
    setNotifications(prev => prev.map(n => (n._id === id ? { ...n, read: true } : n)))
    setUnreadCount(prev => Math.max(0, prev - 1))
    apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {})
  }

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    setUnreadCount(0)
    apiFetch('/api/notifications/read-all', { method: 'PATCH' }).catch(() => {})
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
    <div className="dashboard-shell flex h-screen overflow-hidden bg-[#FAF8F5]">
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/25 z-40 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={[
          'fixed inset-y-0 left-0 z-50 w-[220px] flex-shrink-0 bg-white border-r border-[#E8E4DD] flex flex-col transition-transform duration-200 md:static md:translate-x-0',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        {/* Logo */}
        <div className="h-14 flex items-center justify-between px-5 border-b border-[#E8E4DD] flex-shrink-0">
          <Link href="/" className="flex items-center gap-2 hover:opacity-85 transition-opacity cursor-pointer">
            <div className="w-7 h-7 bg-[#0F766E] rounded-lg flex items-center justify-center flex-shrink-0">
              <Zap size={14} strokeWidth={1.5} className="text-white" />
            </div>
            <span className="text-sm font-semibold text-[#1C1C1C] tracking-tight">VelocityHire</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="md:hidden p-1 rounded-lg text-[#6B6B6B] hover:bg-[#F5F3EF] cursor-pointer"
            aria-label="Close navigation"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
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
                onClick={() => setMobileNavOpen(false)}
                className={[
                  'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/30',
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
        <div ref={userMenuRef} className="px-3 py-3 border-t border-[#E8E4DD] flex-shrink-0 relative">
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
        <header className="h-14 bg-white border-b border-[#E8E4DD] flex items-center justify-between gap-3 px-4 md:px-6 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden w-8 h-8 rounded-lg hover:bg-[#F5F3EF] flex items-center justify-center text-[#6B6B6B] cursor-pointer flex-shrink-0"
              aria-label="Open navigation"
            >
              <Menu size={18} strokeWidth={1.5} />
            </button>
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2 bg-[#F5F3EF] border border-[#E8E4DD] rounded-lg px-3 py-1.5 w-44 sm:w-64 focus-within:ring-2 focus-within:ring-[#0F766E]/20 focus-within:border-[#0F766E] transition-all duration-150"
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
          </div>
          <div ref={notifRef} className="flex items-center gap-2 relative">
            <button
              onClick={handleToggleNotifications}
              className="relative w-8 h-8 rounded-lg hover:bg-[#F5F3EF] flex items-center justify-center text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors duration-150 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell size={16} strokeWidth={1.5} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0F766E] text-white text-[10px] font-semibold flex items-center justify-center leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-10 top-full mt-2 w-80 bg-white border border-[#E8E4DD] rounded-xl shadow-lg z-50 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E8E4DD] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1C1C1C]">
                    Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
                  </span>
                  <div className="flex items-center gap-2.5">
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-medium text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                    <button onClick={() => setNotifOpen(false)} className="text-[11px] text-[#6B6B6B] hover:text-[#1C1C1C] cursor-pointer">Close</button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#F5F3EF]">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-[#9CA3AF] text-center">No notifications yet</p>
                  ) : notifications.map(n => (
                    <Link
                      key={n._id}
                      href={n.link || '/dashboard'}
                      onClick={() => handleMarkNotificationRead(n._id, n.read)}
                      className={`block px-4 py-2.5 hover:bg-[#FAF8F5] transition-colors ${n.read ? 'bg-white' : 'bg-[#F0FDFA]/50'}`}
                    >
                      <div className="flex items-start gap-2">
                        {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0F766E] shrink-0" />}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-[#1C1C1C] font-medium truncate">{n.title}</p>
                          <p className="text-[11px] text-[#6B6B6B] line-clamp-2 mt-0.5">{n.message}</p>
                        </div>
                      </div>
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
