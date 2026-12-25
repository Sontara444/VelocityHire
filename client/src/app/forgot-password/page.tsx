'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Zap, ArrowLeft, Mail, CheckCircle, ArrowRight } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [devResetUrl, setDevResetUrl] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setMessage('')
    setDevResetUrl('')
    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      })
      const data = (await res.json()) as {
        success?: boolean
        message?: string
        devResetUrl?: string
      }
      if (!res.ok) {
        setError(data.message ?? 'Request failed. Please try again.')
        return
      }
      setMessage(data.message ?? 'Reset link sent if account exists.')
      if (data.devResetUrl) setDevResetUrl(data.devResetUrl)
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

        <h1 className="text-xl font-bold text-[#1C1C1C] tracking-tight">Forgot your password?</h1>
        <p className="text-xs text-[#6B6B6B] mt-1">
          Enter your account email and we&apos;ll send a reset link.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">Email address</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full bg-white border border-[#E8E4DD] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[#1C1C1C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{error}</p>
          )}

          {message && (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-2">
              <div className="flex items-start gap-2 text-xs text-[#16A34A]">
                <CheckCircle size={14} className="flex-shrink-0 mt-0.5" />
                <span>{message}</span>
              </div>
              {devResetUrl && (
                <div className="pt-1 border-t border-[#BBF7D0]">
                  <p className="text-[11px] text-[#6B6B6B] mb-1">Dev mode preview (no Resend key configured):</p>
                  <Link
                    href={devResetUrl.replace(/^https?:\/\/[^/]+/, '')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
                  >
                    Open Reset Password Page <ArrowRight size={12} />
                  </Link>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer"
          >
            {loading ? 'Sending…' : 'Send Reset Link'}
          </button>
        </form>
      </div>
    </div>
  )
}
