'use client'

import { useState, useEffect, useCallback } from 'react'
import { getUser } from '@/lib/auth'
import AssessmentPlayer, {
  type AssessmentSessionData,
  type AssessmentSubmitResult,
} from '@/components/assessments/AssessmentPlayer'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export default function EmailAssessmentInvitePage({
  params,
}: {
  params: { token: string }
}) {
  const [backTarget, setBackTarget] = useState<{ href: string; label: string }>({
    href: '/',
    label: 'Return to VelocityHire',
  })

  useEffect(() => {
    const user = getUser()
    if (user?.role === 'candidate') {
      setBackTarget({ href: '/candidate/assessments', label: 'Go to My Assessments' })
    }
  }, [])

  const loadAssessment = useCallback(async () => {
    const res = await fetch(
      `${API}/api/assessments/invite/${encodeURIComponent(params.token)}`,
      {
        headers: { 'Content-Type': 'application/json' },
      }
    )
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(
        (body as { message?: string }).message ?? 'Unable to open assessment invitation'
      )
    }
    return (body as { data: AssessmentSessionData }).data
  }, [params.token])

  const submitAssessment = useCallback(
    async (payload: {
      answers: Array<{ questionId: string; answer: number | string }>
      timeTaken: number
    }) => {
      const res = await fetch(
        `${API}/api/assessments/invite/${encodeURIComponent(params.token)}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          (body as { message?: string }).message ?? 'Failed to submit assessment'
        )
      }
      return (body as { data: AssessmentSubmitResult }).data
    },
    [params.token]
  )

  return (
    <AssessmentPlayer
      loadAssessment={loadAssessment}
      submitAssessment={submitAssessment}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      standalone
    />
  )
}
