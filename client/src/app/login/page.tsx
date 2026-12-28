'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Zap, Eye, EyeOff, ArrowRight, CheckCircle } from 'lucide-react'
import { motion } from 'framer-motion'
import { saveAuth, getToken, getUser } from '@/lib/auth'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'

type Role = 'recruiter' | 'candidate'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export default function LoginPage() {
  const router = useRouter()
  const [role, setRole] = useState<Role>('candidate')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = getToken()
    const user = getUser()
    if (token && user) {
      router.replace(user.role === 'candidate' ? '/candidate' : '/dashboard')
      return
    }
    const params = new URLSearchParams(window.location.search)
    const qRole = params.get('role')
    if (qRole === 'recruiter' || qRole === 'candidate') {
      setRole(qRole)
    }
    const qErr = params.get('error')
    if (qErr) {
      setError(qErr)
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Invalid credentials.')
        return
      }
      saveAuth(data.token, data.user)
      router.push(data.user.role === 'candidate' ? '/candidate' : '/dashboard')
    } catch {
      setError('Unable to connect to server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Left panel — branding */}
      <div className="hidden lg:flex lg:w-[44%] bg-[#0F766E] flex-col justify-between p-12">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-white/20 rounded-xl flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <span className="text-white font-semibold text-base tracking-tight">VelocityHire</span>
        </Link>

        {/* Feature list */}
        <div>
          <h2 className="text-white text-3xl font-bold leading-snug tracking-tight">
            Hire top talent<br />in hours, not weeks
          </h2>
          <p className="text-white/70 mt-4 text-sm leading-relaxed max-w-xs">
            AI-powered screening, smart assessments, and video interviews — all in one platform trusted by 500+ companies.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              '98.5% AI screening accuracy',
              'Average 4.2 days to hire',
              'End-to-end candidate tracking',
              'SOC 2 Type II certified',
            ].map(item => (
              <li key={item} className="flex items-center gap-3 text-white/80 text-sm">
                <CheckCircle size={15} className="text-white/60 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Testimonial */}
        <div className="bg-white/10 rounded-2xl p-5">
          <p className="text-white/90 text-sm leading-relaxed">
            &quot;VelocityHire cut our time-to-hire from 6 weeks to 4 days. The AI screening quality is remarkable.&quot;
          </p>
          <div className="flex items-center gap-3 mt-4">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white text-xs font-bold">MC</div>
            <div>
              <p className="text-white text-xs font-medium">Marcus Chen</p>
              <p className="text-white/60 text-xs">Head of Engineering, Stripe</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        {/* Mobile logo */}
        <Link href="/" className="flex items-center gap-2 mb-10 lg:hidden">
          <div className="w-7 h-7 bg-[#0F766E] rounded-lg flex items-center justify-center">
            <Zap size={14} className="text-white" />
          </div>
          <span className="text-sm font-semibold text-[#1C1C1C]">VelocityHire</span>
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm"
        >
          <h1 className="text-2xl font-bold text-[#1C1C1C] tracking-tight">Welcome back</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Sign in to your account to continue.</p>

          {/* Role toggle */}
          <div className="mt-8 bg-[#F5F3EF] rounded-xl p-1 flex">
            {(['candidate', 'recruiter'] as Role[]).map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={[
                  'flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-150 cursor-pointer capitalize',
                  role === r
                    ? 'bg-white text-[#1C1C1C] shadow-[0_1px_3px_0_rgba(0,0,0,0.08)]'
                    : 'text-[#6B6B6B] hover:text-[#1C1C1C]',
                ].join(' ')}
              >
                {r === 'recruiter' ? 'Recruiter' : 'Candidate'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-[#1C1C1C]">Password</label>
                <Link href="/forgot-password" className="text-xs text-[#0F766E] hover:underline">Forgot password?</Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 pr-10 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B6B6B] cursor-pointer"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <p role="alert" className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white rounded-lg py-2.5 text-sm font-medium transition-colors duration-150 cursor-pointer flex items-center justify-center gap-2 mt-2"
            >
              {loading ? (
                <svg className="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
              ) : (
                <>Sign in <ArrowRight size={14} /></>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-[#E8E4DD]" />
            <span className="text-xs text-[#9CA3AF]">or</span>
            <div className="flex-1 h-px bg-[#E8E4DD]" />
          </div>

          {/* SSO */}
          <GoogleAuthButton role={role} from="login" />

          <p className="text-xs text-[#6B6B6B] text-center mt-6">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="text-[#0F766E] font-medium hover:underline">
              Get started free
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  )
}
