'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform, useInView, type MotionValue } from 'framer-motion'
import {
  ArrowRight, ChevronDown, Zap, Shield, Clock,
  BarChart3, Users, Brain, Menu, X, Bell,
} from 'lucide-react'
import { getToken, getUser, type AuthUser } from '@/lib/auth'

// ─── Typewriter ────────────────────────────────────────────────────────────────

const TYPEWRITER_WORDS = ['hassle-free', 'AI-powered', 'lightning-fast', 'effortless']

function useTypewriter(words: string[], typingSpeed = 75, deletingSpeed = 45, pauseMs = 1800) {
  const [display, setDisplay] = useState(words[0])
  const [phase, setPhase] = useState<'typing' | 'pausing' | 'deleting'>('pausing')
  const [wordIdx, setWordIdx] = useState(0)

  useEffect(() => {
    const word = words[wordIdx % words.length]
    if (phase === 'pausing') {
      const t = setTimeout(() => setPhase('deleting'), pauseMs)
      return () => clearTimeout(t)
    }
    if (phase === 'deleting') {
      if (display.length === 0) {
        setWordIdx(i => (i + 1) % words.length)
        setPhase('typing')
        return
      }
      const t = setTimeout(() => setDisplay(d => d.slice(0, -1)), deletingSpeed)
      return () => clearTimeout(t)
    }
    if (phase === 'typing') {
      if (display.length === word.length) {
        setPhase('pausing')
        return
      }
      const t = setTimeout(() => setDisplay(word.slice(0, display.length + 1)), typingSpeed)
      return () => clearTimeout(t)
    }
  }, [display, phase, wordIdx, words, typingSpeed, deletingSpeed, pauseMs])

  return display
}

function TypewriterHeading() {
  const word = useTypewriter(TYPEWRITER_WORDS)
  return (
    <h1 className="text-[clamp(2.5rem,5vw,4rem)] font-bold text-[#1C1C1C] leading-[1.06] tracking-tight mb-4 max-w-3xl mx-auto">
      VelocityHire,<br />
      Simple and{' '}
      <span className="text-[#0F766E]">
        {word}
        <span className="inline-block w-[3px] h-[0.85em] bg-[#0F766E] ml-0.5 align-middle animate-pulse" />
      </span>
    </h1>
  )
}

// ─── Data ──────────────────────────────────────────────────────────────────────

const COMPANIES = [
  { name: 'Google', path: 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09zM12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23zM5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84zM12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z' },
  { name: 'Microsoft', path: 'M11.4 24H0V12.6h11.4V24zM24 24H12.6V12.6H24V24zM11.4 11.4H0V0h11.4v11.4zM24 11.4H12.6V0H24v11.4z' },
  { name: 'Stripe', path: 'M13.479 9.883c-2.267-.54-3.26-.72-3.26-1.493 0-.647.593-1.01 1.674-1.01 1.993 0 4.04.754 5.451 1.547l.8-4.9C16.516 3.105 14.44 2.5 12 2.5 7.747 2.5 4.93 4.723 4.93 8.1c0 3.84 3.074 4.7 5.594 5.287 2.267.539 3.127.827 3.127 1.601 0 .713-.647 1.067-1.9 1.067-1.953 0-4.3-.714-6.267-2.017l-.8 4.9c1.773 1.12 4.1 1.862 7.067 1.862 4.387 0 7.267-2.134 7.267-5.647 0-3.924-3.127-4.71-5.54-5.27z' },
  { name: 'Airbnb', path: 'M12.003 0C8.404 0 5.421 3.01 5.421 6.574c0 4.897 6.03 11.142 6.3 11.44a.787.787 0 0 0 .562.246.787.787 0 0 0 .564-.243c.273-.298 6.303-6.543 6.303-11.443C19.15 3.01 16.167 0 12.003 0zm0 9.524a2.97 2.97 0 0 1-3.037-2.97 2.97 2.97 0 0 1 3.037-2.968 2.97 2.97 0 0 1 3.037 2.968 2.97 2.97 0 0 1-3.037 2.97zm5.432 4.558c-.88-.252-1.804-.134-2.604.296l-2.828 1.628-2.83-1.628c-.8-.43-1.722-.548-2.6-.296-1.677.478-2.573 2.211-2 3.822.572 1.61 1.883 3.476 3.53 4.552A3.387 3.387 0 0 0 11.56 24h.44a3.42 3.42 0 0 0 1.46-.444c1.645-1.076 2.956-2.942 3.53-4.552.57-1.611-.325-3.344-2.002-3.822z' },
  { name: 'Notion', path: 'M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933z' },
  { name: 'Linear', path: 'M0 14.722l14.722 9.278V14.722H0zm.189-2.495L14.533 0 0 3.473zm15.078-12.04v9.741L2.764 22.244zm.471.188L24 22.148V.718zm.912 22.437L24 20.7V2.31z' },
  { name: 'Figma', path: 'M15.852 8.981h-4.588V0h4.588c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.491-4.49 4.491zM12.735 7.51h3.117c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-3.117V7.51zm0 1.471H8.148c-2.476 0-4.49-2.014-4.49-4.49S5.672 0 8.148 0h4.588v8.981zm-4.587-7.51c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V1.471H8.148zm4.587 15.019H8.148c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h4.588v8.98zM8.148 8.981c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V8.981H8.148zM8.172 24c-2.489 0-4.515-2.014-4.515-4.49s2.014-4.49 4.49-4.49h4.588v4.441c0 2.503-2.047 4.539-4.563 4.539zm-.024-7.51a3.019 3.019 0 0 0-3.019 3.019c0 1.665 1.355 3.019 3.019 3.019 1.665 0 3.019-1.355 3.019-3.019V16.49H8.148zm7.704 0h-.001c-1.665 0-3.019 1.355-3.019 3.019A3.019 3.019 0 0 0 15.852 24c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019z' },
  { name: 'Vercel', path: 'M24 22.525H0L12 1.475z' },
]

const BENEFITS = [
  {
    icon: Zap,
    title: 'Fully Integrated',
    desc: 'Connects with all major ATS platforms, job boards, and HR tools seamlessly.',
  },
  {
    icon: Brain,
    title: 'AI-Powered',
    desc: 'Get fast, accurate candidate insights from our advanced AI screening engine.',
  },
  {
    icon: Clock,
    title: 'Time-Saving',
    desc: 'Screen thousands of resumes in minutes, schedule interviews automatically.',
  },
]

const FEATURES = [
  {
    title: 'Seamless recruitment with VelocityHire',
    desc: 'From job posting to offer letter, VelocityHire integrates all your recruitment workflows — AI screening, assessments, and video interviews — into one powerful platform.',
  },
  {
    title: 'Unified Hiring Operations, Simplified',
    desc: 'Stop juggling multiple tools. Centralise candidate tracking, assessments, video interviews, and analytics in a single, intuitive workspace.',
  },
  {
    title: 'Modern Hiring, Built for Growing Teams',
    desc: 'Scale your talent acquisition with flexible AI tools designed to adapt as your hiring volume and team grow.',
  },
]

const FAQS = [
  {
    q: 'What types of roles can VelocityHire screen for?',
    a: 'VelocityHire works for any role — technical, non-technical, executive, and everything in between. Our AI adapts to the specific skills and criteria for each position.',
  },
  {
    q: 'Is the platform suitable for small and medium-sized businesses?',
    a: 'Absolutely. VelocityHire is designed to scale from startups to enterprise. Our plans accommodate teams of all sizes with no hidden fees.',
  },
  {
    q: 'Can I integrate VelocityHire with other tools we use?',
    a: 'Yes! VelocityHire integrates with popular ATS platforms, calendar apps, Slack, and thousands more tools via our open API and native integrations.',
  },
  {
    q: 'How secure is our candidate data on this platform?',
    a: 'We take security seriously. All data is encrypted at rest and in transit. We are SOC 2 Type II compliant and fully GDPR ready.',
  },
]

// ─── Shared ────────────────────────────────────────────────────────────────────

function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="vh-logo-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0D9488" />
          <stop offset="1" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#vh-logo-bg)" />
      {/* Left arm — full opacity */}
      <polygon points="5,8 13,8 16,24" fill="white" />
      {/* Right arm — slightly dimmed for geometric depth */}
      <polygon points="19,8 27,8 16,24" fill="white" fillOpacity="0.78" />
    </svg>
  )
}

function Logo({ showText = true }: { showText?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={32} />
      {showText && (
        <span className="font-bold text-[#1C1C1C] text-[17px] tracking-tight leading-none">
          Velocity<span className="text-[#0F766E]">Hire</span>
        </span>
      )}
    </div>
  )
}

function GradientBlobs() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute left-0 top-0 w-2/5 h-full bg-gradient-to-r from-[#ccfbf1]/40 via-[#e0fdf4]/20 to-transparent" />
      <div className="absolute right-0 top-0 w-2/5 h-full bg-gradient-to-l from-[#f0fdf4]/40 via-[#d1fae5]/20 to-transparent" />
      <div className="absolute left-1/3 top-1/4 w-1/3 h-1/2 bg-[#f0fdfa]/30 blur-3xl rounded-full" />
    </div>
  )
}

// ─── Navbar ────────────────────────────────────────────────────────────────────

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

const NAV_ITEMS = [
  { label: 'Features', href: '#features' },
  { label: 'Pricing',  href: '#pricing'  },
  {
    label: 'Company',
    items: [
      { label: 'Why VelocityHire', href: '#benefits'        },
      { label: 'Open Roles',       href: '/candidate/jobs'  },
      { label: 'Testimonials',     href: '#testimonials'    },
      { label: 'FAQ',              href: '#faq'             },
    ],
  },
  {
    label: 'Resources',
    items: [
      { label: 'Features',       href: '#features' },
      { label: 'Pricing',        href: '#pricing'  },
      { label: 'Privacy Policy', href: '/privacy'  },
      { label: 'Terms',          href: '/terms'    },
    ],
  },
]

function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null)
  const [authedUser, setAuthedUser] = useState<AuthUser | null>(null)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const token = getToken()
    const user = getUser()
    if (token && user) setAuthedUser(user)
  }, [])

  function toggleDropdown(label: string) {
    setActiveDropdown(prev => prev === label ? null : label)
  }

  useEffect(() => {
    if (!activeDropdown) return
    const handler = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveDropdown(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [activeDropdown])

  return (
    <nav ref={navRef} className="fixed top-0 left-0 right-0 z-50 bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E8E4DD]">
      <div className="max-w-7xl mx-auto px-6 h-[60px] flex items-center justify-between gap-8">

        {/* Logo */}
        <Link href="/" className="shrink-0" onClick={() => setActiveDropdown(null)}>
          <Logo />
        </Link>

        {/* Center nav */}
        <div className="hidden md:flex items-center gap-0.5 flex-1 justify-center">
          {NAV_ITEMS.map(item => (
            <div key={item.label} className="relative">
              {'href' in item ? (
                <a
                  href={item.href}
                  className="flex items-center px-3.5 py-2 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] rounded-lg transition-all"
                >
                  {item.label}
                </a>
              ) : (
                <>
                  <button
                    onClick={() => toggleDropdown(item.label)}
                    className="flex items-center gap-1 px-3.5 py-2 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] rounded-lg transition-all cursor-pointer"
                  >
                    {item.label}
                    <ChevronDown className={`w-3.5 h-3.5 opacity-50 transition-transform duration-200 ${activeDropdown === item.label ? 'rotate-180' : ''}`} />
                  </button>

                  {activeDropdown === item.label && (
                    <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-44 bg-white border border-[#E8E4DD] rounded-xl shadow-lg py-1.5 z-50">
                      {item.items.map(sub => (
                        <a
                          key={sub.label}
                          href={sub.href}
                          className="block px-4 py-2 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] hover:bg-[#F5F3EF] transition-colors"
                          onClick={() => setActiveDropdown(null)}
                        >
                          {sub.label}
                        </a>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {/* Right CTA */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {authedUser ? (
            <Link
              href={authedUser.role === 'candidate' ? '/candidate' : '/dashboard'}
              className="text-sm px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors font-medium shadow-sm inline-flex items-center gap-1.5"
            >
              Go to Dashboard <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <>
              <Link href="/login" className="text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors px-3 py-2">
                Log in
              </Link>
              <Link href="/signup" className="text-sm px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors font-medium shadow-sm">
                Get started free
              </Link>
            </>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden p-1.5 rounded-lg hover:bg-[#F5F3EF] transition-colors cursor-pointer"
          onClick={() => setMobileOpen(o => !o)}
        >
          {mobileOpen ? <X className="w-5 h-5 text-[#1C1C1C]" /> : <Menu className="w-5 h-5 text-[#1C1C1C]" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden bg-[#FAF8F5] border-t border-[#E8E4DD] px-6 py-3 space-y-0.5">
          {NAV_ITEMS.map(item => (
            <div key={item.label}>
              {'href' in item ? (
                <a href={item.href} className="block py-2.5 text-sm text-[#6B6B6B] border-b border-[#F5F3EF]">
                  {item.label}
                </a>
              ) : (
                <>
                  <button
                    onClick={() => toggleDropdown(item.label)}
                    className="w-full flex items-center justify-between py-2.5 text-sm text-[#6B6B6B] border-b border-[#F5F3EF] cursor-pointer"
                  >
                    {item.label}
                    <ChevronDown className={`w-4 h-4 opacity-40 transition-transform duration-200 ${activeDropdown === item.label ? 'rotate-180' : ''}`} />
                  </button>
                  {activeDropdown === item.label && (
                    <div className="pl-4 pb-1 space-y-0.5 bg-[#F5F3EF]/50 rounded-lg mb-1">
                      {item.items.map(sub => (
                        <a key={sub.label} href={sub.href} className="block py-2 text-sm text-[#6B6B6B] hover:text-[#1C1C1C]">
                          {sub.label}
                        </a>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          <div className="pt-3 flex flex-col gap-2">
            {authedUser ? (
              <Link
                href={authedUser.role === 'candidate' ? '/candidate' : '/dashboard'}
                className="text-center text-sm py-2.5 bg-[#0F766E] text-white rounded-lg font-medium hover:bg-[#115E59] transition-colors"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className="text-center text-sm py-2.5 border border-[#E8E4DD] rounded-lg text-[#1C1C1C] hover:bg-[#F5F3EF] transition-colors">
                  Log in
                </Link>
                <Link href="/signup" className="text-center text-sm py-2.5 bg-[#0F766E] text-white rounded-lg font-medium hover:bg-[#115E59] transition-colors">
                  Get started free
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}

// ─── Hero ──────────────────────────────────────────────────────────────────────

function DashboardMockup() {
  return (
    <div className="w-full rounded-t-2xl overflow-hidden border border-[#E8E4DD] border-b-0 shadow-[0_-8px_40px_rgba(0,0,0,0.06)] bg-white flex">
      {/* Sidebar */}
      <div className="hidden lg:flex w-48 shrink-0 bg-white border-r border-[#E8E4DD] flex-col p-4 gap-1">
        <div className="mb-4">
          <Logo />
        </div>
        {['Jobs', 'Candidates', 'Assessments', 'Interviews', 'Analytics', 'Settings'].map(item => (
          <div
            key={item}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-default ${
              item === 'Candidates'
                ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                : 'text-[#6B6B6B]'
            }`}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
            {item}
          </div>
        ))}
        <div className="mt-auto p-3 bg-[#F5F3EF] rounded-xl border border-[#E8E4DD]">
          <p className="font-semibold text-xs text-[#1C1C1C] mb-0.5">Upgrade plan</p>
          <p className="text-xs text-[#6B6B6B] mb-2">Unlock AI scoring & analytics</p>
          <button className="w-full py-1.5 bg-[#0F766E] text-white rounded-lg text-xs font-medium hover:bg-[#115E59] transition-colors">
            See plans
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 grid grid-cols-2 grid-rows-2 gap-3 bg-[#FAF8F5] min-h-[620px]">
        {/* Pipeline chart */}
        <div className="bg-white rounded-xl p-4 border border-[#E8E4DD] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-sm text-[#1C1C1C]">Hiring Pipeline</p>
            <span className="text-xs text-[#6B6B6B] bg-[#F5F3EF] px-2 py-0.5 rounded-full border border-[#E8E4DD]">
              This Month
            </span>
          </div>
          <div className="flex items-end gap-1 flex-1 mt-2">
            {[42, 58, 70, 48, 85, 65, 40, 90, 55, 72, 46, 80].map((h, i) => (
              <div
                key={i}
                style={{ height: `${h}%` }}
                className={`flex-1 rounded-sm ${i === 8 ? 'bg-[#0F766E]' : 'bg-[#5EEAD4]/50'}`}
              />
            ))}
          </div>
          <div className="flex gap-4 mt-3">
            <span className="flex items-center gap-1.5 text-xs text-[#6B6B6B]">
              <span className="w-2 h-2 rounded-sm bg-[#5EEAD4]/50 inline-block border border-[#5EEAD4]" />
              Applicants
            </span>
            <span className="flex items-center gap-1.5 text-xs text-[#6B6B6B]">
              <span className="w-2 h-2 rounded-sm bg-[#0F766E] inline-block" />
              Hired
            </span>
          </div>
        </div>

        {/* Top candidates */}
        <div className="bg-white rounded-xl p-4 border border-[#E8E4DD] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-sm text-[#1C1C1C]">Top Candidates</p>
            <span className="text-xs text-[#6B6B6B]">···</span>
          </div>
          <div className="space-y-3 flex-1">
            {[
              { name: 'Arjun Sharma', role: 'Eng II', score: 94 },
              { name: 'Priya Mehta', role: 'Designer', score: 88 },
              { name: 'Rahul Singh', role: 'PM', score: 91 },
              { name: 'Ananya Patel', role: 'Data Sci', score: 96 },
              { name: 'Vikram Das', role: 'DevOps', score: 82 },
            ].map(c => (
              <div key={c.name} className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#F0FDFA] flex items-center justify-center text-xs font-bold text-[#0F766E] shrink-0 border border-[#99F6E4]">
                  {c.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-[#1C1C1C] truncate">{c.name}</p>
                  <p className="text-xs text-[#6B6B6B]">{c.role}</p>
                </div>
                <span className="text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] px-1.5 py-0.5 rounded border border-[#99F6E4]">
                  {c.score}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Active applications */}
        <div className="bg-white rounded-xl p-4 border border-[#E8E4DD] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-sm text-[#1C1C1C]">Active Applications</p>
            <span className="text-xs text-[#0F766E] cursor-pointer hover:underline">See All</span>
          </div>
          <div className="flex-1">
            <div className="grid grid-cols-4 text-xs text-[#6B6B6B] px-1 pb-2 border-b border-[#F5F3EF]">
              <span>Candidate</span>
              <span>Role</span>
              <span>Score</span>
              <span>Status</span>
            </div>
            {[
              { name: 'James K.', role: 'Frontend', score: 78, status: 'Screening', cls: 'bg-[#F5F3EF] text-[#6B6B6B]' },
              { name: 'Sara L.', role: 'Backend', score: 92, status: 'Interview', cls: 'bg-[#EFF6FF] text-[#2563EB]' },
              { name: 'Mike T.', role: 'Design', score: 65, status: 'Review', cls: 'bg-[#FFFBEB] text-[#D97706]' },
              { name: 'Chen W.', role: 'DevOps', score: 88, status: 'Offer', cls: 'bg-[#F0FDF4] text-[#16A34A]' },
              { name: 'Aiko R.', role: 'Data', score: 74, status: 'Screening', cls: 'bg-[#F5F3EF] text-[#6B6B6B]' },
            ].map(c => (
              <div key={c.name} className="grid grid-cols-4 text-xs items-center py-2.5 border-b border-[#F5F3EF] last:border-0">
                <span className="font-medium text-[#1C1C1C]">{c.name}</span>
                <span className="text-[#6B6B6B]">{c.role}</span>
                <div className="flex items-center gap-1 pr-2">
                  <div className="flex-1 bg-[#F5F3EF] rounded-full h-1.5">
                    <div style={{ width: `${c.score}%` }} className="h-1.5 rounded-full bg-[#0F766E]" />
                  </div>
                </div>
                <span className={`inline-block px-1.5 py-0.5 rounded-full text-xs ${c.cls}`}>
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Funnel donut */}
        <div className="bg-white rounded-xl p-4 border border-[#E8E4DD] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-sm text-[#1C1C1C]">Hiring Funnel</p>
            <span className="text-xs text-[#6B6B6B]">···</span>
          </div>
          <div className="flex items-center gap-4 flex-1">
            <div className="relative shrink-0">
              <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#F5F3EF" strokeWidth="3.5" />
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#0F766E" strokeWidth="3.5" strokeDasharray="60 40" />
                <circle
                  cx="18" cy="18" r="15.9" fill="none" stroke="#CCFBF1"
                  strokeWidth="3.5" strokeDasharray="25 75" strokeDashoffset="-60"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-base font-bold text-[#1C1C1C]">847</span>
                <span className="text-xs text-[#6B6B6B]">Total</span>
              </div>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] shrink-0" />
                <span className="text-[#6B6B6B]">Screened <b className="text-[#1C1C1C]">60%</b></span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#CCFBF1] shrink-0 border border-[#99F6E4]" />
                <span className="text-[#6B6B6B]">Interviewed <b className="text-[#1C1C1C]">25%</b></span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5F3EF] shrink-0 border border-[#E8E4DD]" />
                <span className="text-[#6B6B6B]">Offered <b className="text-[#1C1C1C]">15%</b></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Hero({ onBookDemo }: { onBookDemo: () => void }) {
  const dashRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: dashRef,
    offset: ['start 0.95', 'center 0.5'],
  })
  const rotateX = useTransform(scrollYProgress, [0, 1], [28, 0])
  const scale   = useTransform(scrollYProgress, [0, 1], [0.85, 1])
  const opacity = useTransform(scrollYProgress, [0, 1], [0.78, 1])

  return (
    <section
      className="relative flex flex-col items-center text-center px-6 pt-32 pb-16 overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #E3F7F3 0%, #E7F1FE 30%, #ECEEFF 58%, #F2F0FF 80%, #FAF8F5 100%)' }}
    >
      <GradientBlobs />

      <div className="relative z-10 max-w-4xl mx-auto mb-16">
        <div className="inline-flex items-center px-4 py-1.5 rounded-full border border-[#E8E4DD] text-sm text-[#6B6B6B] mb-6 bg-white/70 backdrop-blur-sm">
          AI-powered hiring platform
        </div>

        <TypewriterHeading />

        <p className="text-xl text-[#4A4A4A] max-w-2xl mx-auto mb-4 leading-relaxed">
          Stop spending weeks on hiring. VelocityHire&apos;s AI screens thousands of resumes in minutes,
          conducts video interviews automatically, and surfaces only your best candidates.
        </p>

        <p className="text-base text-[#6B6B6B] max-w-xl mx-auto mb-8 leading-relaxed">
          Trusted by fast-growing teams to cut time-to-hire by <span className="text-[#0F766E] font-semibold">3×</span> — without sacrificing quality.
        </p>

        <div className="flex items-center justify-center gap-4 flex-wrap mb-8">
          <Link
            href="/signup"
            className="px-6 py-3 bg-[#0F766E] text-white font-semibold rounded-xl hover:bg-[#115E59] transition-colors shadow-sm"
          >
            Try VelocityHire for free
          </Link>
          <button
            type="button"
            onClick={onBookDemo}
            className="px-6 py-3 bg-white border border-[#E8E4DD] text-[#1C1C1C] font-medium rounded-xl hover:bg-[#F5F3EF] transition-colors shadow-sm cursor-pointer"
          >
            Book a demo
          </button>
        </div>

        <div className="flex items-center justify-center gap-6 flex-wrap text-sm text-[#6B6B6B]">
          {['No credit card required', 'Setup in 5 minutes', 'Cancel anytime'].map(item => (
            <span key={item} className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-[#0F766E]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              {item}
            </span>
          ))}
        </div>
      </div>

      <div ref={dashRef} className="relative z-10 w-full max-w-6xl mx-auto" style={{ perspective: '1400px' }}>
        <motion.div style={{ rotateX, scale, opacity, transformOrigin: 'top center' }}>
          <DashboardMockup />
        </motion.div>
      </div>
    </section>
  )
}

// ─── Benefits ──────────────────────────────────────────────────────────────────

function Benefits() {
  return (
    <section id="benefits" className="py-28 px-6 bg-white text-center">
      <h2 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold text-[#1C1C1C] leading-[1.08] tracking-tight mb-5">
        Save time<br />Stay competitive
      </h2>
      <p className="text-[#6B6B6B] text-lg max-w-md mx-auto mb-9">
        AI-powered screening, integrated hiring tools, and expert support, all in one place.
      </p>
      <Link
        href="/signup"
        className="inline-flex items-center gap-2 px-6 py-3 bg-[#1C1C1C] text-white font-medium rounded-xl hover:bg-[#333] transition-colors mb-20"
      >
        Try VelocityHire <ArrowRight className="w-4 h-4" />
      </Link>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-10 max-w-4xl mx-auto">
        {BENEFITS.map(b => (
          <div key={b.title} className="flex flex-col items-center gap-4">
            <div className="w-10 h-10 rounded-full border border-[#E8E4DD] flex items-center justify-center bg-white">
              <b.icon className="w-5 h-5 text-[#6B6B6B]" strokeWidth={1.5} />
            </div>
            <h3 className="font-semibold text-[#1C1C1C]">{b.title}</h3>
            <p className="text-sm text-[#6B6B6B] leading-relaxed max-w-[220px] mx-auto">{b.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

// ─── Features ──────────────────────────────────────────────────────────────────

function FeaturePreview({ index }: { index: number }) {
  const previews = [
    // Calendar view
    <div key="cal" className="bg-white rounded-2xl border border-[#E8E4DD] p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <button className="px-3 py-1.5 bg-[#1C1C1C] text-white text-xs rounded-lg font-medium">Today</button>
        <span className="text-sm text-[#1C1C1C] font-medium">February</span>
        <ChevronDown className="w-4 h-4 text-[#6B6B6B] -rotate-90" />
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="text-center text-[#6B6B6B] pb-2">All day</div>
        <div className="text-center text-[#6B6B6B] pb-2">Mon 14</div>
        <div className="text-center text-[#6B6B6B] pb-2">Tue 15</div>
        <div />
        <div className="bg-[#F0FDFA] border border-[#99F6E4] rounded-lg p-3">
          <p className="font-semibold text-[#0F766E]">10–11am</p>
          <p className="text-[#1C1C1C] mt-0.5">AI Screening — Sara L.</p>
          <p className="text-[#0F766E] mt-1 text-xs">• Engineering</p>
        </div>
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3">
          <p className="font-semibold text-[#D97706]">2–3pm</p>
          <p className="text-[#1C1C1C] mt-0.5">Tech Interview</p>
          <p className="text-[#D97706] mt-1 text-xs">• Backend</p>
        </div>
      </div>
    </div>,

    // Candidate card
    <div key="card" className="bg-white rounded-2xl border border-[#E8E4DD] p-5 shadow-sm">
      <div className="text-xs text-[#6B6B6B] mb-3 flex items-center gap-1.5">
        <span className="w-0.5 h-4 bg-[#0F766E] rounded inline-block" />
        Role Pipeline
        <span className="text-[#9CA3AF]">• 12 candidates</span>
      </div>
      <div className="bg-[#FAF8F5] rounded-xl p-5 flex flex-col items-center text-center gap-2 border border-[#E8E4DD]">
        <div className="relative">
          <div className="w-16 h-16 rounded-full bg-[#F0FDFA] border-2 border-[#99F6E4] flex items-center justify-center text-2xl font-bold text-[#0F766E]">
            S
          </div>
          <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-[#0F766E] rounded-xl border-2 border-white flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
          </div>
        </div>
        <p className="font-bold text-[#1C1C1C] mt-1">Sara Lim</p>
        <p className="text-xs text-[#6B6B6B]">Senior Engineer</p>
        <div className="w-full grid grid-cols-2 gap-2 text-xs border-t border-[#E8E4DD] pt-3 mt-1">
          <div className="text-left">
            <p className="text-[#6B6B6B]">Applied</p>
            <p className="font-medium text-[#1C1C1C]">12 Feb 2025</p>
          </div>
          <div className="text-left">
            <p className="text-[#6B6B6B]">AI Score</p>
            <p className="font-bold text-[#0F766E]">94%</p>
          </div>
        </div>
        <div className="w-full space-y-1.5 text-xs pt-2 border-t border-[#E8E4DD] text-left">
          <p className="text-[#6B6B6B]">✉ sara@example.com</p>
          <p className="text-[#6B6B6B]">↗ linkedin.com/in/sara-lim</p>
        </div>
      </div>
    </div>,

    // Analytics
    <div key="analytics" className="bg-white rounded-2xl border border-[#E8E4DD] p-5 shadow-sm">
      <p className="font-semibold text-sm text-[#1C1C1C] mb-4">Hiring Analytics</p>
      <div className="grid grid-cols-2 gap-3 mb-4">
        {[
          ['Time-to-hire', '4.2 days'],
          ['Offer rate', '78%'],
          ['Top source', 'LinkedIn'],
          ['Drop-off', 'Stage 3'],
        ].map(([l, v]) => (
          <div key={l} className="bg-[#F5F3EF] rounded-xl p-3 border border-[#E8E4DD]">
            <p className="text-xs text-[#6B6B6B] mb-0.5">{l}</p>
            <p className="font-bold text-sm text-[#1C1C1C]">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex items-end gap-1.5 h-16 bg-[#F5F3EF] rounded-xl px-3 py-2 border border-[#E8E4DD]">
        {[50, 70, 40, 85, 90, 60, 75].map((h, i) => (
          <div
            key={i}
            style={{ height: `${h}%` }}
            className={`flex-1 rounded-sm ${i === 4 ? 'bg-[#0F766E]' : 'bg-[#CCFBF1]'}`}
          />
        ))}
      </div>
    </div>,
  ]

  return <>{previews[index]}</>
}

function FeaturesSection() {
  const [active, setActive] = useState(0)
  const sectionRef = useRef<HTMLElement>(null)
  const itemRefs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const onScroll = () => {
      const mid = window.innerHeight * 0.62
      let bestIdx = 0
      let bestDist = Infinity
      itemRefs.current.forEach((el, i) => {
        if (!el) return
        const { top, height } = el.getBoundingClientRect()
        const dist = Math.abs(top + height / 2 - mid)
        if (dist < bestDist) { bestDist = dist; bestIdx = i }
      })
      setActive(bestIdx)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <section ref={sectionRef} id="features" className="px-6 bg-[#FAF8F5]" style={{ paddingTop: '8rem', paddingBottom: '22vh' }}>
      <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-14 items-start">
        {/* Left: accordion */}
        <div>
          <p className="text-xs font-semibold text-[#6B6B6B] uppercase tracking-widest mb-5">Key Features</p>
          <h2 className="text-[clamp(2rem,4.5vw,3.5rem)] font-bold text-[#1C1C1C] leading-tight mb-4">
            VelocityHire to match your hiring needs.
          </h2>
          <p className="text-[#6B6B6B] mb-8">Concepts to fit your recruitment workflow</p>
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1C1C] text-white font-medium rounded-xl hover:bg-[#333] transition-colors mb-10"
          >
            Try VelocityHire <ArrowRight className="w-4 h-4" />
          </Link>

          <div className="space-y-2">
            {FEATURES.map((f, i) => (
              <div
                key={i}
                ref={el => { itemRefs.current[i] = el }}
                onClick={() => setActive(i)}
                className={`w-full text-left px-5 py-6 rounded-xl border transition-all duration-300 cursor-pointer ${
                  active === i
                    ? 'bg-white border-[#E8E4DD] shadow-sm'
                    : 'border-transparent hover:bg-white/60'
                }`}
              >
                <div className="flex items-center gap-3 mb-2.5">
                  <span className={`w-1 h-5 rounded-full shrink-0 transition-colors duration-300 ${active === i ? 'bg-[#0F766E]' : 'bg-[#E8E4DD]'}`} />
                  <p className={`font-semibold text-base transition-colors duration-300 ${active === i ? 'text-[#1C1C1C]' : 'text-[#6B6B6B]'}`}>{f.title}</p>
                </div>
                <p className={`text-sm ml-4 leading-relaxed transition-colors duration-300 ${active === i ? 'text-[#6B6B6B]' : 'text-[#C4BDB5]'}`}>
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: sticky preview */}
        <div className="hidden md:block sticky top-24 self-start">
          <div className="bg-white rounded-2xl p-6 min-h-[580px] flex items-center justify-center border border-[#E8E4DD] shadow-sm">
            <motion.div
              key={active}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="w-full"
            >
              <FeaturePreview index={active} />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Testimonial ───────────────────────────────────────────────────────────────

function FillWord({ word, progress, i, total }: { word: string; progress: MotionValue<number>; i: number; total: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const start = i / total
    const end = Math.min((i + 1.5) / total, 1)
    return progress.on('change', (v) => {
      const t = Math.max(0, Math.min(1, (v - start) / (end - start)))
      const r = Math.round(200 - t * 185)
      const g = Math.round(200 - t * 82)
      const b = Math.round(200 - t * 90)
      if (ref.current) ref.current.style.color = `rgb(${r},${g},${b})`
    })
  }, [progress, i, total])
  return <span ref={ref} style={{ color: 'rgb(200,200,200)' }}>{word} </span>
}

function Testimonial() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'end 0.3'] })

  const words = 'VelocityHire completely transformed our recruitment, candidate screening, and hiring workflows.'.split(' ')

  return (
    <section id="testimonials" ref={ref} className="relative py-28 px-6 overflow-hidden bg-[#FAF8F5]">
      <GradientBlobs />
      <div className="relative z-10 max-w-4xl mx-auto text-center">
        <p className="text-[clamp(1.5rem,4vw,3rem)] font-bold leading-tight mb-12">
          &ldquo;{words.map((w, i) => (
            <FillWord key={i} word={w} progress={scrollYProgress} i={i} total={words.length} />
          ))}&rdquo;
        </p>
        <div className="flex items-center justify-center gap-4">
          <span className="text-base font-semibold text-[#6B6B6B] border-r border-[#E8E4DD] pr-4">TalentOps</span>
          <div className="text-left">
            <p className="font-semibold text-[#1C1C1C]">Anika Rao</p>
            <p className="text-sm text-[#6B6B6B]">Head of Talent</p>
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Marquee ───────────────────────────────────────────────────────────────────

function LogoMarquee() {
  return (
    <section
      className="py-12 border-y border-[#E8E4DD] overflow-hidden bg-white"
      style={{ maskImage: 'linear-gradient(to right, transparent, black 12%, black 88%, transparent)', WebkitMaskImage: 'linear-gradient(to right, transparent, black 12%, black 88%, transparent)' }}
    >
      <div className="flex items-center gap-12 animate-marquee whitespace-nowrap">
        {[...COMPANIES, ...COMPANIES].map((c, i) => (
          <span key={i} className="inline-flex items-center gap-2.5 text-[#C4BDB5] font-semibold text-base tracking-wide shrink-0 select-none">
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 fill-current" aria-hidden="true">
              <path d={c.path} />
            </svg>
            {c.name}
          </span>
        ))}
      </div>
    </section>
  )
}

// ─── Extra Features ────────────────────────────────────────────────────────────

const EXTRA_FEATURES = [
  {
    icon: Bell,
    title: 'Smart Notifications',
    desc: 'Get real-time alerts on candidate progress, interview schedules, and offer deadlines — never miss a critical step.',
    extra: (
      <div className="mt-6 bg-[#FAF8F5] rounded-xl border border-[#E8E4DD] p-3.5 flex items-start gap-3">
        <div className="w-8 h-8 bg-[#F0FDFA] rounded-lg flex items-center justify-center shrink-0 border border-[#99F6E4]">
          <Bell className="w-4 h-4 text-[#0F766E]" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[#1C1C1C]">Sara Lim completed assessment</p>
          <p className="text-xs text-[#6B6B6B] mt-0.5">Score: 94% — Ready for interview</p>
        </div>
      </div>
    ),
  },
  {
    icon: Users,
    title: 'Candidate Profiles',
    desc: 'Unified profiles with AI-parsed resume data, assessment scores, interview notes, and full activity history.',
    extra: (
      <div className="mt-6 flex -space-x-2">
        {['A', 'S', 'R', 'P', 'V'].map(l => (
          <div key={l} className="w-9 h-9 rounded-full bg-[#F0FDFA] border-2 border-white flex items-center justify-center text-xs font-bold text-[#0F766E]">{l}</div>
        ))}
        <div className="w-9 h-9 rounded-full bg-[#0F766E] border-2 border-white flex items-center justify-center text-xs font-bold text-white">+8</div>
      </div>
    ),
  },
  {
    icon: Shield,
    title: 'AI Proctoring',
    desc: 'Enterprise-grade assessment integrity. Our AI monitors tests in real-time while maintaining a great candidate experience.',
  },
  {
    icon: BarChart3,
    title: 'Hiring Analytics',
    desc: 'Deep insights into your funnel. Track time-to-hire, source quality, drop-off rates, and diversity metrics.',
  },
]

function ExtraFeatures() {
  const sectionRef = useRef<HTMLElement>(null)
  const isInView = useInView(sectionRef, { once: true, amount: 0.12 })

  return (
    <section ref={sectionRef} id="pricing" className="py-28 px-6 bg-white text-center">
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="text-xs font-semibold text-[#6B6B6B] uppercase tracking-widest mb-5">Extra Features</p>
        <h2 className="text-[clamp(2rem,5vw,3.5rem)] font-bold text-[#1C1C1C] leading-tight mb-5">
          Seamless operations<br />and better outcomes.
        </h2>
        <p className="text-[#6B6B6B] max-w-md mx-auto mb-9">
          Say goodbye to scattered tools. Keep detailed candidate records and automate your entire hiring funnel.
        </p>
        <Link
          href="/signup"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1C1C] text-white font-medium rounded-xl hover:bg-[#333] transition-colors mb-16"
        >
          Try VelocityHire <ArrowRight className="w-4 h-4" />
        </Link>
      </motion.div>

      <div className="grid md:grid-cols-2 gap-5 max-w-5xl mx-auto text-left">
        {EXTRA_FEATURES.map((item, i) => (
          <motion.div
            key={item.title}
            initial={{ opacity: 0, y: 36 }}
            animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 36 }}
            transition={{ duration: 0.55, delay: 0.15 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="bg-[#FAF8F5] rounded-2xl p-8 border border-[#E8E4DD]"
          >
            <div className="w-11 h-11 bg-white rounded-xl border border-[#E8E4DD] flex items-center justify-center mb-5 shadow-sm">
              <item.icon className="w-5 h-5 text-[#6B6B6B]" strokeWidth={1.5} />
            </div>
            <h3 className="font-bold text-lg text-[#1C1C1C] mb-2">{item.title}</h3>
            <p className="text-[#6B6B6B] text-sm leading-relaxed">{item.desc}</p>
            {item.extra}
          </motion.div>
        ))}
      </div>
    </section>
  )
}

// ─── Bento Features ────────────────────────────────────────────────────────────

function BentoSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const isInView = useInView(sectionRef, { once: true, amount: 0.08 })

  const textCards = [
    { icon: Brain,     title: 'AI-Powered Screening',    desc: 'Unlock faster, smarter screening with automated resume analysis and scoring.' },
    { icon: Clock,     title: 'Interview Scheduling',    desc: 'Automate interview coordination and eliminate back-and-forth with candidates.' },
    { icon: Users,     title: 'Candidate Skill Matching', desc: 'Match candidates to roles based on skills and experience using AI.' },
    { icon: BarChart3, title: 'Real-Time Insights',      desc: 'View candidate funnel performance and hiring KPIs instantly.' },
  ]

  return (
    <section ref={sectionRef} className="py-28 px-6 bg-[#FAF8F5]">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-12"
        >
          <span className="inline-flex items-center px-4 py-1.5 rounded-full border border-[#E8E4DD] bg-white text-sm text-[#6B6B6B] mb-6">
            Changing the Norm
          </span>
          <h2 className="text-[clamp(2rem,4.5vw,3.2rem)] font-bold text-[#1C1C1C] leading-tight max-w-3xl">
            We have simplified hiring with AI automation and data-driven insights.
          </h2>
        </motion.div>

        {/* 4-col bento grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Row 1 */}
          {/* R1C1 – visual: AI resume card */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl overflow-hidden bg-[#0F766E] p-5 flex flex-col justify-between h-[280px]"
          >
            <div className="bg-white/10 rounded-xl p-3 text-white/80 text-xs font-medium">Resume screening</div>
            <div className="space-y-2">
              {[['Sara Lim', '94%'], ['Alex Chen', '88%'], ['Priya S.', '81%']].map(([name, score]) => (
                <div key={name} className="flex items-center justify-between bg-white/10 rounded-lg px-3 py-2">
                  <span className="text-white text-xs font-medium">{name}</span>
                  <span className="text-[#5EEAD4] text-xs font-bold">{score}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* R1C2 – text: AI Screening */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-white border border-[#E8E4DD] p-6 flex flex-col justify-between h-[280px]"
          >
            <div className="w-10 h-10 bg-[#F0FDFA] rounded-xl flex items-center justify-center border border-[#99F6E4]">
              <Brain className="w-5 h-5 text-[#0F766E]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="font-bold text-[#1C1C1C] text-lg mb-2">{textCards[0].title}</h3>
              <p className="text-[#6B6B6B] text-sm leading-relaxed">{textCards[0].desc}</p>
            </div>
          </motion.div>

          {/* R1C3 – visual: calendar */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl overflow-hidden bg-[#1C1C1C] p-5 flex flex-col gap-3 h-[280px]"
          >
            <div className="text-white/50 text-xs font-medium uppercase tracking-widest">February</div>
            <div className="grid grid-cols-5 gap-1.5 flex-1">
              {[
                { d: 'M', slots: [false, true,  false] },
                { d: 'T', slots: [true,  false, true ] },
                { d: 'W', slots: [false, true,  false] },
                { d: 'T', slots: [true,  true,  false] },
                { d: 'F', slots: [false, false, true ] },
              ].map(col => (
                <div key={col.d} className="flex flex-col gap-1.5">
                  <div className="text-white/30 text-[10px] text-center font-medium">{col.d}</div>
                  {col.slots.map((booked, i) => (
                    <div key={i} className={`rounded-md h-14 flex items-center justify-center ${booked ? 'bg-[#0F766E]' : 'bg-white/5'}`}>
                      {booked && <div className="w-1.5 h-1.5 rounded-full bg-white/70" />}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </motion.div>

          {/* R1C4 – text: Interview Scheduling */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-white border border-[#E8E4DD] p-6 flex flex-col justify-between h-[280px]"
          >
            <div className="w-10 h-10 bg-[#F0FDFA] rounded-xl flex items-center justify-center border border-[#99F6E4]">
              <Clock className="w-5 h-5 text-[#0F766E]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="font-bold text-[#1C1C1C] text-lg mb-2">{textCards[1].title}</h3>
              <p className="text-[#6B6B6B] text-sm leading-relaxed">{textCards[1].desc}</p>
            </div>
          </motion.div>

          {/* Row 2 */}
          {/* R2C1 – text: Candidate Skill Matching */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-white border border-[#E8E4DD] p-6 flex flex-col justify-between h-[280px]"
          >
            <div className="w-10 h-10 bg-[#F0FDFA] rounded-xl flex items-center justify-center border border-[#99F6E4]">
              <Users className="w-5 h-5 text-[#0F766E]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="font-bold text-[#1C1C1C] text-lg mb-2">{textCards[2].title}</h3>
              <p className="text-[#6B6B6B] text-sm leading-relaxed">{textCards[2].desc}</p>
            </div>
          </motion.div>

          {/* R2C2 – visual: skill bars */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-[#0F766E] p-5 flex flex-col justify-between h-[280px]"
          >
            <div className="text-white font-semibold text-sm">Skill Match</div>
            <div className="space-y-3">
              {[['React', 92], ['Node.js', 85], ['TypeScript', 78], ['System Design', 70]].map(([skill, pct]) => (
                <div key={skill as string}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-white/80">{skill}</span>
                    <span className="text-[#5EEAD4] font-bold">{pct}%</span>
                  </div>
                  <div className="h-1.5 bg-white/15 rounded-full overflow-hidden">
                    <div className="h-full bg-white rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* R2C3 – text: Real-Time Insights */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-white border border-[#E8E4DD] p-6 flex flex-col justify-between h-[280px]"
          >
            <div className="w-10 h-10 bg-[#F0FDFA] rounded-xl flex items-center justify-center border border-[#99F6E4]">
              <BarChart3 className="w-5 h-5 text-[#0F766E]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="font-bold text-[#1C1C1C] text-lg mb-2">{textCards[3].title}</h3>
              <p className="text-[#6B6B6B] text-sm leading-relaxed">{textCards[3].desc}</p>
            </div>
          </motion.div>

          {/* R2C4 – visual: mini analytics */}
          <motion.div
            initial={{ opacity: 0, y: 28 }} animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
            transition={{ duration: 0.5, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl bg-[#1C1C1C] p-5 flex flex-col justify-between h-[280px]"
          >
            <div className="flex justify-between items-start">
              <div>
                <p className="text-white/50 text-xs">Hired this month</p>
                <p className="text-white text-2xl font-bold mt-0.5">24</p>
              </div>
              <span className="bg-[#0F766E]/30 text-[#5EEAD4] text-xs font-bold px-2 py-1 rounded-lg">+18%</span>
            </div>
            <div className="flex items-end gap-1 h-24">
              {[30, 55, 42, 70, 58, 85, 65, 90, 72, 80].map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}%` }}
                  className={`flex-1 rounded-sm ${i === 7 ? 'bg-[#0F766E]' : 'bg-white/10'}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#0F766E]" />
              <span className="text-white/50 text-xs">Avg time-to-hire: 4.2 days</span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}

// ─── FAQ ───────────────────────────────────────────────────────────────────────

function FAQ() {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <section id="faq" className="py-28 px-6 bg-[#FAF8F5]">
      <div className="max-w-5xl mx-auto grid md:grid-cols-[1fr_1.5fr] gap-16 items-start">
        <div>
          <p className="text-xs font-semibold text-[#6B6B6B] uppercase tracking-widest mb-4">FAQ</p>
          <h2 className="text-[clamp(2rem,4vw,3rem)] font-bold text-[#1C1C1C] leading-tight">
            Questions &<br />Answers
          </h2>
        </div>

        <div className="space-y-2.5">
          {FAQS.map((f, i) => (
            <div key={i} className="bg-white rounded-xl overflow-hidden border border-[#E8E4DD]">
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left gap-4 cursor-pointer"
              >
                <span className="font-medium text-[#1C1C1C] text-sm leading-snug">{f.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#6B6B6B] shrink-0 transition-transform duration-200 ${
                    open === i ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {open === i && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="px-5 pb-5 text-sm text-[#6B6B6B] leading-relaxed"
                >
                  {f.a}
                </motion.div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── CTA Banner ────────────────────────────────────────────────────────────────

function CTABanner() {
  return (
    <section className="py-10 px-6 bg-white">
      <div className="max-w-6xl mx-auto relative rounded-3xl overflow-hidden px-8 py-28 text-center border border-[#E8E4DD]">
        <GradientBlobs />
        <div className="relative z-10">
          <p className="text-sm text-[#6B6B6B] mb-5">Sign up</p>
          <h2 className="text-[clamp(2.5rem,7vw,5rem)] font-bold text-[#1C1C1C] leading-tight mb-7">
            Start building a better<br />hiring workflow
          </h2>
          <p className="text-[#6B6B6B] max-w-md mx-auto mb-10">
            AI screening, video interviews, and expert hiring tools, all in one place.
          </p>
          <Link
            href="/signup"
            className="text-[#0F766E] font-medium underline underline-offset-4 hover:text-[#115E59] transition-colors"
          >
            Try VelocityHire for free
          </Link>
        </div>
      </div>
    </section>
  )
}

// ─── Footer ────────────────────────────────────────────────────────────────────

function Footer() {
  const [subEmail, setSubEmail] = useState('')
  const [subBusy, setSubBusy] = useState(false)
  const [subMsg, setSubMsg] = useState('')
  const [subErr, setSubErr] = useState('')

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubMsg('')
    setSubErr('')
    if (!subEmail.trim()) {
      setSubErr('Please enter your email.')
      return
    }
    setSubBusy(true)
    try {
      const res = await fetch(`${API}/api/public/newsletter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: subEmail.trim() }),
      })
      const data = (await res.json()) as { message?: string }
      if (!res.ok) throw new Error(data.message || 'Subscription failed.')
      setSubMsg(data.message || 'Subscribed!')
      setSubEmail('')
    } catch (err) {
      setSubErr(err instanceof Error ? err.message : 'Unable to subscribe right now.')
    } finally {
      setSubBusy(false)
    }
  }

  return (
    <footer className="border-t border-[#E8E4DD] py-16 px-6 bg-[#FAF8F5]">
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-10">
        <div>
          <Logo />
          <p className="text-xs text-[#6B6B6B] mt-5 mb-1">Email</p>
          <p className="text-sm text-[#1C1C1C]">hello@velocityhire.ai</p>
        </div>

        <div>
          <p className="font-semibold text-sm text-[#1C1C1C] mb-4">Pages</p>
          <div className="space-y-2.5">
            <a href="#features" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Features</a>
            <a href="#pricing" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Pricing</a>
            <Link href="/candidate/jobs" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Open Roles</Link>
            <Link href="/login" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Sign in</Link>
            <Link href="/signup" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Get started</Link>
          </div>
        </div>

        <div>
          <p className="font-semibold text-sm text-[#1C1C1C] mb-4">Policy</p>
          <div className="space-y-2.5">
            <Link href="/privacy" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">Terms &amp; Conditions</Link>
            <a href="#faq" className="block text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors">FAQ</a>
          </div>
        </div>

        <div>
          <p className="font-semibold text-sm text-[#1C1C1C] mb-4">Newsletter</p>
          <form onSubmit={handleSubscribe} className="flex gap-2">
            <input
              type="email"
              value={subEmail}
              onChange={e => setSubEmail(e.target.value)}
              placeholder="Email"
              className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#E8E4DD] rounded-lg outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 transition-colors bg-white"
            />
            <button
              type="submit"
              disabled={subBusy}
              className="px-3 py-2 bg-[#1C1C1C] text-white text-sm rounded-lg hover:bg-[#333] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {subBusy ? 'Saving…' : 'Subscribe'}
            </button>
          </form>
          {subMsg && <p className="text-xs text-[#0F766E] mt-2">{subMsg}</p>}
          {subErr && <p className="text-xs text-[#DC2626] mt-2">{subErr}</p>}
        </div>
      </div>

      <div className="max-w-6xl mx-auto mt-14 pt-8 border-t border-[#E8E4DD] text-center text-xs text-[#9CA3AF]">
        © Copyright 2025 | VelocityHire — AI-Powered Hiring Platform
      </div>
    </footer>
  )
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function Home() {
  const [demoOpen, setDemoOpen] = useState(false)
  const [demoName, setDemoName] = useState('')
  const [demoEmail, setDemoEmail] = useState('')
  const [demoCompany, setDemoCompany] = useState('')
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoErr, setDemoErr] = useState('')
  const [demoSuccess, setDemoSuccess] = useState('')

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setDemoErr('')
    setDemoSuccess('')
    if (demoName.trim().length < 2 || !demoEmail.trim()) {
      setDemoErr('Please enter your name and work email.')
      return
    }
    setDemoBusy(true)
    try {
      const res = await fetch(`${API}/api/public/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: demoName.trim(),
          email: demoEmail.trim(),
          company: demoCompany.trim() || undefined,
        }),
      })
      const data = (await res.json()) as { message?: string }
      if (!res.ok) throw new Error(data.message || 'Request failed.')
      setDemoSuccess(data.message || 'Demo requested!')
      setDemoName('')
      setDemoEmail('')
      setDemoCompany('')
    } catch (err) {
      setDemoErr(err instanceof Error ? err.message : 'Unable to connect to server.')
    } finally {
      setDemoBusy(false)
    }
  }

  return (
    <main className="bg-[#FAF8F5]">
      <Navbar />
      <Hero onBookDemo={() => { setDemoErr(''); setDemoSuccess(''); setDemoOpen(true) }} />
      <Benefits />
      <FeaturesSection />
      <Testimonial />
      <LogoMarquee />
      <ExtraFeatures />
      <BentoSection />
      <FAQ />
      <CTABanner />
      <Footer />

      {demoOpen && (
        <div
          className="fixed inset-0 bg-black/25 z-50 flex items-center justify-center p-4"
          onClick={e => e.target === e.currentTarget && setDemoOpen(false)}
        >
          <div className="bg-white border border-[#E8E4DD] rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1C1C1C]">Book a VelocityHire Demo</h2>
                <p className="text-xs text-[#6B6B6B] mt-0.5">See AI screening, assessments, and interviews in action.</p>
              </div>
              <button onClick={() => setDemoOpen(false)} className="p-1.5 hover:bg-[#F5F3EF] rounded-lg cursor-pointer text-[#6B6B6B]">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleDemoSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Full Name</label>
                <input
                  value={demoName}
                  onChange={e => setDemoName(e.target.value)}
                  placeholder="Jane Smith"
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Work Email</label>
                <input
                  type="email"
                  value={demoEmail}
                  onChange={e => setDemoEmail(e.target.value)}
                  placeholder="jane@company.com"
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1">Company (optional)</label>
                <input
                  value={demoCompany}
                  onChange={e => setDemoCompany(e.target.value)}
                  placeholder="Acme Inc."
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>
              {demoErr && <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{demoErr}</p>}
              {demoSuccess && <p className="text-xs text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">{demoSuccess}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setDemoOpen(false)} className="px-4 py-2 border border-[#E8E4DD] rounded-lg text-xs font-medium text-[#6B6B6B] cursor-pointer">
                  Close
                </button>
                <button
                  type="submit"
                  disabled={demoBusy}
                  className="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white rounded-lg text-xs font-medium cursor-pointer"
                >
                  {demoBusy ? 'Submitting…' : 'Request Demo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
