'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Zap, Menu, X, Bell, ChevronDown, User, LogOut } from 'lucide-react'
import { getUser, getToken, clearAuth, AUTH_CHANGE_EVENT, type AuthUser } from '@/lib/auth'
import { apiFetch } from '@/lib/api'
import { useAutoRefresh } from '@/lib/useAutoRefresh'
import { useClickOutside } from '@/lib/useClickOutside'

const NAV_LINKS = [
  { label: 'Dashboard',   href: '/candidate'              },
  { label: 'Browse Jobs', href: '/candidate/jobs'         },
  { label: 'Assessments', href: '/candidate/assessments'  },
  { label: 'Interviews',  href: '/candidate/interview'    },
  { label: 'Profile',     href: '/candidate/profile'      },
]

function initials(name: string): string {
  return name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
}

interface CandidateLayoutProps {
  children: React.ReactNode
}

export default function CandidateLayout({ children }: CandidateLayoutProps) {
  const pathname = usePathname()
  const router   = useRouter()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen]     = useState(false)
  const [notifOpen, setNotifOpen]           = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const closeNotif = useCallback(() => setNotifOpen(false), [])
  const closeDropdown = useCallback(() => setDropdownOpen(false), [])
  useClickOutside(notifRef, closeNotif, notifOpen)
  useClickOutside(dropdownRef, closeDropdown, dropdownOpen)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authorized, setAuthorized] = useState(false)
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
    if (storedUser.role !== 'candidate') {
      router.replace('/dashboard')
      return
    }
    setUser(storedUser)
    setAuthorized(true)

    const syncUser = () => setUser(getUser())
    window.addEventListener(AUTH_CHANGE_EVENT, syncUser)
    window.addEventListener('storage', syncUser)
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser)
      window.removeEventListener('storage', syncUser)
    }
  }, [router])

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
    if (next) {
      setDropdownOpen(false)
      refreshNotifications()
    }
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

  const handleSignOut = () => {
    clearAuth()
    router.push('/login')
  }

  const displayName     = user?.name     ?? 'Candidate'
  const displayEmail    = user?.email    ?? ''
  const displayInitials = user?.name ? initials(user.name) : 'C'

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E8E4DD]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          {/* Logo + Nav */}
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2 hover:opacity-85 transition-opacity cursor-pointer">
              <div className="w-7 h-7 bg-[#0F766E] rounded-lg flex items-center justify-center flex-shrink-0">
                <Zap size={14} strokeWidth={1.5} className="text-white" />
              </div>
              <span className="text-sm font-semibold text-[#1C1C1C] tracking-tight">VelocityHire</span>
            </Link>

            <nav className="hidden md:flex items-center gap-0.5">
              {NAV_LINKS.map(link => {
                const isActive =
                  pathname === link.href ||
                  (link.href !== '/candidate' && pathname.startsWith(link.href))
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={[
                      'px-3 py-1.5 rounded-lg text-sm transition-colors duration-150 cursor-pointer',
                      isActive
                        ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                        : 'text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF]',
                    ].join(' ')}
                  >
                    {link.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 relative">
            <div ref={notifRef} className="relative">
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
                <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-[#E8E4DD] rounded-xl shadow-lg z-50 overflow-hidden">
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
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-[#6B6B6B] hover:text-[#1C1C1C] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F5F3EF]">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-[#9CA3AF] text-center">No notifications yet</p>
                    ) : notifications.map(n => (
                      <Link
                        key={n._id}
                        href={n.link || '/candidate'}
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
            </div>

            {/* Avatar + dropdown */}
            <div ref={dropdownRef} className="relative hidden md:block">
              <button
                onClick={() => setDropdownOpen(p => !p)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F5F3EF] transition-colors duration-150 cursor-pointer"
                aria-label="Account menu"
              >
                <div className="w-7 h-7 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
                  {displayInitials}
                </div>
                <span className="text-sm font-medium text-[#1C1C1C]">{displayName}</span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className={['text-[#6B6B6B] transition-transform duration-150', dropdownOpen ? 'rotate-180' : ''].join(' ')}
                />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-[#E8E4DD] rounded-xl shadow-sm z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E8E4DD]">
                    <p className="text-sm font-medium text-[#1C1C1C] truncate">{displayName}</p>
                    <p className="text-xs text-[#6B6B6B] truncate">{displayEmail}</p>
                  </div>
                  <ul className="py-1">
                    <li>
                      <Link
                        href="/candidate/profile"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] transition-colors duration-150 cursor-pointer"
                      >
                        <User size={14} strokeWidth={1.5} />
                        My Profile
                      </Link>
                    </li>
                    <li>
                      <button
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-[#DC2626] hover:bg-[#F5F3EF] transition-colors duration-150 cursor-pointer"
                        onClick={handleSignOut}
                      >
                        <LogOut size={14} strokeWidth={1.5} />
                        Sign Out
                      </button>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(p => !p)}
              className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#6B6B6B] hover:bg-[#F5F3EF] hover:text-[#1C1C1C] transition-colors duration-150 cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileMenuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E8E4DD] bg-white px-4 py-3 space-y-0.5">
            {NAV_LINKS.map(link => {
              const isActive = pathname === link.href
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={[
                    'block px-3 py-2 rounded-lg text-sm transition-colors duration-150 cursor-pointer',
                    isActive
                      ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                      : 'text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF]',
                  ].join(' ')}
                >
                  {link.label}
                </Link>
              )
            })}
            <div className="pt-2 mt-1 border-t border-[#E8E4DD]">
              <div className="flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#0F766E] flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
                    {displayInitials}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#1C1C1C]">{displayName}</p>
                    <p className="text-xs text-[#6B6B6B]">{displayEmail}</p>
                  </div>
                </div>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 text-xs text-[#DC2626] cursor-pointer"
                >
                  <LogOut size={13} strokeWidth={1.5} />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-6xl mx-auto px-6 py-8">{children}</main>
    </div>
  )
}
