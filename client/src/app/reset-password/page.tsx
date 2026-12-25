'use client'

import { useState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { Zap, Lock, CheckCircle, ArrowLeft, Eye, EyeOff } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const token = searchParams.get('token') ?? ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!token) {
      setError('Missing reset token. Please request a new reset link.')
      return
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      })
      const data = (await res.json()) as { message?: string }
      if (!res.ok) {
        setError(data.message ?? 'Failed to reset password.')
        return
      }
      setDone(true)
      setTimeout(() => router.push('/login'), 1500)
    } catch {
      setError('Unable to connect to server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center px-6 py-12">
      <Link href="/" className="flex items-center gap-2 mb-8">
        <div className="w-8 h-8 bg-[#0F766E] rounded-xl flex items-center justify-center">
          <Zap size={16} className="text-white" />
        </div>
        <span className="text-base font-semibold text-[#1C1C1C] tracking-tight">VelocityHire</span>
      </Link>

      <div className="w-full max-w-sm bg-white border border-[#E8E4DD] rounded-2xl p-8 shadow-sm">
        <Link href="/login" className="inline-flex items-center gap-1.5 text-xs text-[#6B6B6B] hover:text-[#1C1C1C] mb-5">
          <ArrowLeft size={13} />Back to Sign in
        </Link>

        <h1 className="text-xl font-bold text-[#1C1C1C] tracking-tight">Set a new password</h1>
        <p className="text-xs text-[#6B6B6B] mt-1">Choose a strong password for your account.</p>

        {!token && !done ? (
          <div role="alert" className="mt-6 bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 space-y-2">
            <p className="text-xs font-medium text-[#DC2626]">
              Invalid or missing reset token.
            </p>
            <p className="text-xs text-[#6B6B6B]">Please request a new password reset link.</p>
            <Link href="/forgot-password" className="inline-block text-xs font-medium text-[#0F766E] hover:underline">
              Request new reset link →
            </Link>
          </div>
        ) : done ? (
          <div className="mt-6 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#16A34A]">
              <CheckCircle size={16} />Password updated!
            </div>
            <p className="text-xs text-[#6B6B6B]">Redirecting you to Sign in…</p>
            <Link href="/login" className="inline-block text-xs font-medium text-[#0F766E] hover:underline">
              Go to Sign in now →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">New password</label>
              <div className="relative">
                <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
                <button
                  type="button"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B6B6B] cursor-pointer"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">Confirm new password</label>
              <div className="relative">
                <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] transition-colors"
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B6B6B] cursor-pointer"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer"
            >
              {loading ? 'Updating…' : 'Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#6B6B6B]">Loading…</div>}>
      <ResetPasswordForm />
    </Suspense>
  )
}
