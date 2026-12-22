'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Zap, Eye, EyeOff, ArrowRight, CheckCircle } from 'lucide-react'
import { motion } from 'framer-motion'
import { saveAuth, getToken, getUser } from '@/lib/auth'

type Role = 'recruiter' | 'candidate'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export default function SignupPage() {
  const router = useRouter()
  const [role, setRole] = useState<Role>('recruiter')
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = getToken()
    const user = getUser()
    if (token && user) {
      router.replace(user.role === 'candidate' ? '/candidate' : '/dashboard')
    }
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim() || !email || !password || !confirmPassword) {
      setError('Please fill in all fields.')
      return
    }
    if (role === 'recruiter' && companyName.trim() && companyName.trim().length < 2) {
      setError('Company name must be at least 2 characters.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`${API}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email,
          password,
          role,
          ...(role === 'recruiter' && companyName.trim() ? { companyName: companyName.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Registration failed. Please try again.')
        return
      }
      saveAuth(data.token, data.user)
      router.push(role === 'recruiter' ? '/dashboard' : '/candidate')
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
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-white/20 rounded-xl flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <span className="text-white font-semibold text-base tracking-tight">VelocityHire</span>
        </Link>

        <div>
          <h2 className="text-white text-3xl font-bold leading-snug tracking-tight">
            Start hiring smarter<br />today — it&apos;s free
          </h2>
          <p className="text-white/70 mt-4 text-sm leading-relaxed max-w-xs">
            Set up in minutes. No credit card required. Join 500+ companies already transforming their hiring with AI.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              'Free forever plan available',
              'AI-powered resume screening',
              'Automated interview scheduling',
              'Real-time analytics dashboard',
            ].map(item => (
              <li key={item} className="flex items-center gap-3 text-white/80 text-sm">
                <CheckCircle size={15} className="text-white/60 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white/10 rounded-2xl p-5">
          <p className="text-white/90 text-sm leading-relaxed">
            &quot;We went from 200 applications to 8 qualified interviews in under 24 hours. VelocityHire is a game changer.&quot;
          </p>
          <div className="flex items-center gap-3 mt-4">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white text-xs font-bold">SR</div>
            <div>
              <p className="text-white text-xs font-medium">Sarah Rodriguez</p>
              <p className="text-white/60 text-xs">VP of People, Notion</p>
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
          <h1 className="text-2xl font-bold text-[#1C1C1C] tracking-tight">Create your account</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Get started free — no credit card required.</p>

          {/* Role toggle */}
          <div className="mt-8 bg-[#F5F3EF] rounded-xl p-1 flex">
            {(['recruiter', 'candidate'] as Role[]).map(r => (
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
            {/* Full name */}
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                Full name
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Jane Smith"
                className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
              />
            </div>

            {/* Company name (recruiter) */}
            {role === 'recruiter' && (
              <div>
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                  Company name <span className="text-[#9CA3AF] font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  placeholder="Acme Inc."
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
              </div>
            )}

            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 pr-10 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B6B6B] cursor-pointer"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Confirm password */}
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                Confirm password
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2.5 pr-10 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B6B6B] cursor-pointer"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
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
                <>Create account <ArrowRight size={14} /></>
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
          <button className="w-full bg-white border border-[#E8E4DD] hover:bg-[#F5F3EF] text-[#1C1C1C] rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2.5">
            <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </button>

          <p className="text-xs text-[#6B6B6B] text-center mt-6">
            Already have an account?{' '}
            <Link href="/login" className="text-[#0F766E] font-medium hover:underline">
              Sign in
            </Link>
          </p>

          <p className="text-[10px] text-[#9CA3AF] text-center mt-4 leading-relaxed">
            By creating an account you agree to our{' '}
            <Link href="#" className="underline hover:text-[#6B6B6B]">Terms of Service</Link>
            {' '}and{' '}
            <Link href="#" className="underline hover:text-[#6B6B6B]">Privacy Policy</Link>.
          </p>
        </motion.div>
      </div>
    </div>
  )
}
