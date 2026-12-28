'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Zap, AlertCircle, User, Briefcase, ArrowRight } from 'lucide-react'
import { saveAuth, type AuthUser } from '@/lib/auth'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

type ExchangeResult = { token: string; user: AuthUser }
type PendingProfile = { name: string; email: string; suggestedRole: 'recruiter' | 'candidate' }

const inflightExchanges = new Map<string, Promise<ExchangeResult>>()

function exchangeGoogleCode(code: string): Promise<ExchangeResult> {
  const existing = inflightExchanges.get(code)
  if (existing) return existing

  const promise = fetch(`${API}/api/auth/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  }).then(async res => {
    const data = (await res.json()) as {
      success?: boolean
      token?: string
      user?: AuthUser
      message?: string
    }
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.message || 'Google authentication failed.')
    }
    return { token: data.token, user: data.user }
  })

  inflightExchanges.set(code, promise)
  setTimeout(() => inflightExchanges.delete(code), 30000)
  return promise
}

export default function GoogleCallbackPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [setupToken, setSetupToken] = useState('')
  const [pending, setPending] = useState<PendingProfile | null>(null)
  const [chosenRole, setChosenRole] = useState<'candidate' | 'recruiter'>('candidate')
  const [companyName, setCompanyName] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const setup = params.get('setup')
    const oauthErr = params.get('error')

    if (oauthErr) {
      setError(oauthErr)
      return
    }

    if (setup) {
      setSetupToken(setup)
      fetch(`${API}/api/auth/google/pending?setup=${encodeURIComponent(setup)}`)
        .then(async res => {
          const data = (await res.json()) as { data?: PendingProfile; message?: string }
          if (!res.ok || !data.data) {
            throw new Error(data.message || 'Google sign-up session expired. Please try again.')
          }
          if (!cancelled) {
            setPending(data.data)
            setChosenRole(data.data.suggestedRole === 'recruiter' ? 'recruiter' : 'candidate')
          }
        })
        .catch(err => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.')
          }
        })
      return
    }

    if (!code) {
      setError('Missing Google sign-in authorization code.')
      return
    }

    exchangeGoogleCode(code)
      .then(({ token, user }) => {
        if (cancelled) return
        saveAuth(token, user)
        router.replace(user.role === 'candidate' ? '/candidate' : '/dashboard')
      })
      .catch(err => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.')
      })

    return () => {
      cancelled = true
    }
  }, [router])

  const handleCompleteSignup = async () => {
    if (!setupToken || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch(`${API}/api/auth/google/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setupToken,
          role: chosenRole,
          ...(chosenRole === 'recruiter' && companyName.trim().length >= 2
            ? { companyName: companyName.trim() }
            : {}),
        }),
      })
      const data = (await res.json()) as {
        token?: string
        user?: AuthUser
        message?: string
      }
      if (!res.ok || !data.token || !data.user) {
        setError(data.message || 'Unable to finish Google sign-up.')
        setSubmitting(false)
        return
      }
      saveAuth(data.token, data.user)
      router.replace(data.user.role === 'candidate' ? '/candidate' : '/dashboard')
    } catch {
      setError('Unable to connect to server. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-6">
      <div className="bg-white border border-[#E8E4DD] rounded-2xl p-8 max-w-md w-full shadow-sm">
        <div className="w-10 h-10 bg-[#0F766E] rounded-xl flex items-center justify-center mx-auto mb-4">
          <Zap size={18} className="text-white" />
        </div>
        {error ? (
          <div className="text-center">
            <div className="flex items-center justify-center gap-1.5 text-[#DC2626] mb-2">
              <AlertCircle size={16} />
              <p className="text-sm font-semibold">Google Sign-In Failed</p>
            </div>
            <p className="text-xs text-[#6B6B6B] mb-5">{error}</p>
            <Link
              href="/login"
              className="inline-block w-full bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg py-2.5 text-sm font-medium transition-colors"
            >
              Back to Sign in
            </Link>
          </div>
        ) : pending ? (
          <div>
            <h1 className="text-lg font-semibold text-[#1C1C1C] text-center">
              Choose your account type
            </h1>
            <p className="text-xs text-[#6B6B6B] text-center mt-1 mb-5">
              Signed in as <strong className="text-[#1C1C1C]">{pending.email}</strong>. Select how you want to use VelocityHire:
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                type="button"
                onClick={() => setChosenRole('candidate')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  chosenRole === 'candidate'
                    ? 'border-[#0F766E] bg-[#F0FDFA] ring-1 ring-[#0F766E]'
                    : 'border-[#E8E4DD] bg-white hover:bg-[#FAF8F5]'
                }`}
              >
                <User size={16} className={chosenRole === 'candidate' ? 'text-[#0F766E]' : 'text-[#6B6B6B]'} />
                <p className="text-sm font-semibold text-[#1C1C1C] mt-2">Candidate</p>
                <p className="text-[11px] text-[#6B6B6B] mt-0.5 leading-snug">
                  Apply to jobs, take assessments &amp; interviews
                </p>
              </button>

              <button
                type="button"
                onClick={() => setChosenRole('recruiter')}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  chosenRole === 'recruiter'
                    ? 'border-[#0F766E] bg-[#F0FDFA] ring-1 ring-[#0F766E]'
                    : 'border-[#E8E4DD] bg-white hover:bg-[#FAF8F5]'
                }`}
              >
                <Briefcase size={16} className={chosenRole === 'recruiter' ? 'text-[#0F766E]' : 'text-[#6B6B6B]'} />
                <p className="text-sm font-semibold text-[#1C1C1C] mt-2">Recruiter</p>
                <p className="text-[11px] text-[#6B6B6B] mt-0.5 leading-snug">
                  Post jobs, screen &amp; hire talent
                </p>
              </button>
            </div>

            {chosenRole === 'recruiter' && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-[#1C1C1C] mb-1.5">
                  Company name <span className="text-[#9CA3AF] font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  placeholder="Acme Inc."
                  className="w-full bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleCompleteSignup}
              disabled={submitting}
              className="w-full bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? 'Creating account…' : `Continue as ${chosenRole === 'recruiter' ? 'Recruiter' : 'Candidate'}`}
              {!submitting && <ArrowRight size={14} />}
            </button>
          </div>
        ) : (
          <div className="text-center">
            <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-[#1C1C1C]">Completing Google sign-in…</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Redirecting to your workspace</p>
          </div>
        )}
      </div>
    </div>
  )
}
