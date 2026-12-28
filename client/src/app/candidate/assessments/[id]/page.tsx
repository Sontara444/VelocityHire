'use client'

import { useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { apiFetch } from '@/lib/api'
import AssessmentPlayer, {
  type AssessmentSessionData,
  type AssessmentSubmitResult,
} from '@/components/assessments/AssessmentPlayer'

function AssessmentRoom({ assessmentId }: { assessmentId: string }) {
  const searchParams = useSearchParams()
  const applicationId = searchParams.get('applicationId') ?? ''

  const loadAssessment = useCallback(async () => {
    const query = applicationId ? `?applicationId=${encodeURIComponent(applicationId)}` : ''
    const res = await apiFetch<{ success: boolean; data: AssessmentSessionData }>(
      `/api/assessments/${assessmentId}/questions${query}`
    )
    return res.data
  }, [assessmentId, applicationId])

  const submitAssessment = useCallback(
    async (payload: {
      answers: Array<{ questionId: string; answer: number | string }>
      timeTaken: number
    }) => {
      const res = await apiFetch<{ success: boolean; data: AssessmentSubmitResult }>(
        `/api/assessments/${assessmentId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers: payload.answers,
            applicationId,
            timeTaken: payload.timeTaken,
          }),
        }
      )
      return res.data
    },
    [assessmentId, applicationId]
  )

  return (
    <AssessmentPlayer
      loadAssessment={loadAssessment}
      submitAssessment={submitAssessment}
      backHref="/candidate/assessments"
      backLabel="Back to Assessments"
    />
  )
}

export default function AssessmentRoomPage({ params }: { params: { id: string } }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
        </div>
      }
    >
      <AssessmentRoom assessmentId={params.id} />
    </Suspense>
  )
}
