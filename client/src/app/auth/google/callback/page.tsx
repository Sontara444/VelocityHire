'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Zap, AlertCircle } from 'lucide-react'
import { saveAuth, type AuthUser } from '@/lib/auth'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

type ExchangeResult = { token: string; user: AuthUser }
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

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const oauthErr = params.get('error')

    if (oauthErr) {
      setError(oauthErr)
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

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-6">
      <div className="bg-white border border-[#E8E4DD] rounded-2xl p-8 max-w-sm w-full text-center shadow-sm">
        <div className="w-10 h-10 bg-[#0F766E] rounded-xl flex items-center justify-center mx-auto mb-4">
          <Zap size={18} className="text-white" />
        </div>
        {error ? (
          <>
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
          </>
        ) : (
          <>
            <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-[#1C1C1C]">Completing Google sign-in…</p>
            <p className="text-xs text-[#6B6B6B] mt-1">Redirecting to your workspace</p>
          </>
        )}
      </div>
    </div>
  )
}
