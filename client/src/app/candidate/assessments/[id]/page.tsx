'use client'

import { useState, useEffect, useCallback, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  Clock, ChevronLeft, ChevronRight, List, CheckCircle, AlertCircle, Play, RotateCcw, Code2,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface ApiQuestion {
  id: string
  text: string
  options: string[]
  starterCode?: string
  difficulty: string
  points: number
}

interface ApiAssessmentData {
  id: string
  title: string
  type: string
  timeLimit: number   // minutes
  totalPoints: number
  questions: ApiQuestion[]
}

interface SubmitResult {
  score: number
  earnedPoints: number
  totalPoints: number
  passed: boolean
  passingScore: number
  breakdown: {
    questionId: string
    question: string
    submitted: number | string | undefined
    correct: number | string
    isCorrect: boolean
    points: number
    explanation?: string
  }[]
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E']

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return [h, m, s].map(v => String(v).padStart(2, '0')).join(':')
  return [m, s].map(v => String(v).padStart(2, '0')).join(':')
}

function isQuestionAnswered(q: ApiQuestion, value: number | string | undefined): boolean {
  if (value === undefined) return false
  if ((q.options ?? []).length > 0) return typeof value === 'number'
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0) return false
  if (q.starterCode && trimmed === q.starterCode.trim()) return false
  return true
}

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

// ─── Result Screen ─────────────────────────────────────────────────────────────

function ResultScreen({ result, title }: { result: SubmitResult; title: string }) {
  const scoreColor = result.score >= 80 ? '#16A34A' : result.score >= 60 ? '#D97706' : '#DC2626'

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-4">
      <div className="bg-white border border-[#E8E4DD] rounded-2xl shadow-sm p-10 max-w-lg w-full text-center">
        {result.passed
          ? <CheckCircle className="w-14 h-14 text-[#16A34A] mx-auto" strokeWidth={1.5} />
          : <AlertCircle className="w-14 h-14 text-[#DC2626] mx-auto" strokeWidth={1.5} />}
        <h2 className="text-2xl font-semibold text-[#1C1C1C] mt-4">Assessment Submitted</h2>
        <p className="text-sm text-[#6B6B6B] mt-2">{title}</p>

        <div className="flex items-stretch gap-0 bg-[#F5F3EF] rounded-xl overflow-hidden border border-[#E8E4DD] mt-6">
          {[
            { label: 'Your Score', value: `${result.score}%`, color: scoreColor },
            { label: 'Passing Score', value: `${result.passingScore}%`, color: '#6B6B6B' },
            { label: 'Result', value: result.passed ? 'Passed' : 'Failed', color: result.passed ? '#16A34A' : '#DC2626' },
          ].map((item, i, arr) => (
            <div key={item.label} className={`flex-1 text-center p-4 ${i < arr.length - 1 ? 'border-r border-[#E8E4DD]' : ''}`}>
              <p className="text-xl font-bold" style={{ color: item.color }}>{item.value}</p>
              <p className="text-xs text-[#9CA3AF] mt-0.5">{item.label}</p>
            </div>
          ))}
        </div>

        {result.breakdown.length > 0 && (
          <div className="mt-6 text-left space-y-2 max-h-64 overflow-y-auto">
            <p className="text-sm font-semibold text-[#1C1C1C] mb-3">Answer Breakdown</p>
            {result.breakdown.map((b, i) => (
              <div key={b.questionId} className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs ${
                b.isCorrect ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-[#FEF2F2] border-[#FECACA]'
              }`}>
                <span className={`flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center font-bold text-white text-[10px] ${b.isCorrect ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`}>
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[#1C1C1C] font-medium leading-snug truncate">{b.question}</p>
                  {!b.isCorrect && b.explanation && (
                    <p className="text-[#6B6B6B] mt-1 leading-relaxed">{b.explanation}</p>
                  )}
                </div>
                <span className={`flex-shrink-0 font-semibold ${b.isCorrect ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {b.isCorrect ? `+${b.points}` : '0'}
                </span>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={() => window.location.href = '/candidate/assessments'}
          className="mt-6 w-full bg-[#0F766E] hover:bg-[#115E59] text-white py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
        >
          Back to Assessments
        </button>
      </div>
    </div>
  )
}

// ─── Assessment Room ───────────────────────────────────────────────────────────

function AssessmentRoom({ assessmentId }: { assessmentId: string }) {
  const searchParams = useSearchParams()
  const applicationId = searchParams.get('applicationId') ?? ''

  const [data, setData] = useState<ApiAssessmentData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [currentQ, setCurrentQ] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number | string>>({})
  const [timeLeft, setTimeLeft] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [codeOutput, setCodeOutput] = useState<{ logs: string[]; error?: string } | null>(null)

  useEffect(() => {
    const query = applicationId ? `?applicationId=${encodeURIComponent(applicationId)}` : ''
    apiFetch<{ success: boolean; data: ApiAssessmentData }>(`/api/assessments/${assessmentId}/questions${query}`)
      .then(r => {
        setData(r.data)
        setTimeLeft(r.data.timeLimit * 60)
      })
      .catch(e => setLoadError(e.message ?? 'Failed to load assessment'))
      .finally(() => setLoading(false))
  }, [assessmentId, applicationId])

  const handleSubmit = useCallback(async () => {
    if (!data || submitting || submitted) return
    setSubmitting(true)
    setSubmitError('')
    const formattedAnswers = data.questions.map(q => ({
      questionId: q.id,
      answer: answers[q.id] ?? -1,
    }))
    try {
      const res = await apiFetch<{ success: boolean; data: SubmitResult }>(
        `/api/assessments/${assessmentId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers: formattedAnswers,
            applicationId,
            timeTaken: data.timeLimit * 60 - timeLeft,
          }),
        }
      )
      setResult(res.data)
      setSubmitted(true)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Failed to submit assessment')
      setSubmitting(false)
    }
  }, [data, answers, assessmentId, applicationId, timeLeft, submitting, submitted])

  const submitRef = useRef(handleSubmit)
  const timerStartedRef = useRef(false)
  const autoSubmittedRef = useRef(false)

  useEffect(() => {
    submitRef.current = handleSubmit
  }, [handleSubmit])

  useEffect(() => {
    if (data && timeLeft > 0) timerStartedRef.current = true
  }, [data, timeLeft])

  // Countdown timer interval (runs once per active session instead of recreating each second)
  useEffect(() => {
    if (!data || submitted) return
    const interval = setInterval(() => {
      setTimeLeft(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [data, submitted])

  // Auto-submit safely outside setState updater when countdown reaches 0
  useEffect(() => {
    if (timerStartedRef.current && data && !submitted && timeLeft === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true
      submitRef.current()
    }
  }, [data, submitted, timeLeft])

  if (loading) {
    return (
      <div className="flex h-screen overflow-hidden bg-white">
        <div className="w-96 border-r border-[#E8E4DD] p-6 space-y-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-12 rounded-xl" />)}
        </div>
        <div className="flex-1 bg-[#FAF8F5] flex items-center justify-center">
          <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
        </div>
      </div>
    )
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
        <div className="text-center max-w-sm">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-[#1C1C1C]">Failed to load assessment</p>
          <p className="text-sm text-[#6B6B6B] mt-1">{loadError}</p>
          <button onClick={() => window.location.href = '/candidate/assessments'}
            className="mt-4 text-sm text-[#0F766E] underline cursor-pointer">
            Back to Assessments
          </button>
        </div>
      </div>
    )
  }

  if (submitted && result) {
    return <ResultScreen result={result} title={data.title} />
  }

  const questions = data.questions
  const total = questions.length
  const question = questions[currentQ]
  const answeredSet = new Set(
    questions.filter(q => isQuestionAnswered(q, answers[q.id])).map(q => q.id)
  )
  const answeredCount = answeredSet.size
  const isWarning = timeLeft < 300
  const hasOptions = (question.options ?? []).length > 0
  const isCoding = !hasOptions && data.type === 'coding'

  const goToQuestion = (index: number) => {
    setCodeOutput(null)
    setCurrentQ(index)
  }

  const currentCode =
    typeof answers[question.id] === 'string'
      ? String(answers[question.id])
      : (question.starterCode ?? '')

  const handleRunCode = () => {
    const logs: string[] = []
    const mockConsole = {
      log: (...args: unknown[]) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
      warn: (...args: unknown[]) => logs.push(args.map(a => String(a)).join(' ')),
      error: (...args: unknown[]) => logs.push(`Error: ${args.map(a => String(a)).join(' ')}`),
    }
    try {
      const fn = new Function('console', currentCode) as (c: typeof mockConsole) => unknown
      const ret = fn(mockConsole)
      if (ret !== undefined) logs.push(`→ ${typeof ret === 'object' ? JSON.stringify(ret) : String(ret)}`)
      setCodeOutput({ logs: logs.length > 0 ? logs : ['Executed cleanly (no console output).'] })
    } catch (err) {
      setCodeOutput({
        logs,
        error: err instanceof Error ? err.message : 'Runtime error',
      })
    }
  }

  const handleCodeTab = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return
    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = currentCode.slice(0, start) + '  ' + currentCode.slice(end)
    setAnswers(p => ({ ...p, [question.id]: next }))
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 2
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden bg-white">

      {/* ── TOP BAR ── */}
      <div className="h-14 flex-shrink-0 bg-white border-b border-[#E8E4DD] flex items-center justify-between px-6">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-[#1C1C1C] truncate">{data.title}</span>
          <span className="text-[#E8E4DD]">·</span>
          <span className="text-xs text-[#6B6B6B] capitalize hidden sm:block">{data.type}</span>
        </div>

        <div className="flex flex-col items-center">
          <div className={`font-mono text-base font-medium tabular-nums px-3 py-1 rounded-lg transition-all ${
            isWarning ? 'text-[#DC2626] bg-[#FEF2F2]' : 'text-[#1C1C1C]'
          }`}>
            {formatTime(timeLeft)}
          </div>
          <p className="text-xs text-[#6B6B6B]">{answeredCount}/{total} answered</p>
        </div>

        <button
          onClick={handleSubmit}
          disabled={submitting}
          className={`text-sm font-medium px-4 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
            answeredCount > 0
              ? 'bg-[#DC2626] text-white hover:bg-red-700'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          }`}
        >
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
      </div>

      {/* ── MAIN BODY ── */}
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">

        {/* ── LEFT PANEL — Question ── */}
        <div className={`${isCoding ? 'w-full md:w-[540px] lg:w-[620px]' : 'w-full md:w-96'} border-b md:border-b-0 md:border-r border-[#E8E4DD] flex flex-col bg-white min-h-0 flex-1 md:flex-initial`}>
          <div className="p-5 border-b border-[#E8E4DD]">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-[#6B6B6B] uppercase tracking-wide">
                Question {currentQ + 1} of {total}
              </p>
              <span className="text-xs capitalize text-[#9CA3AF]">{question.difficulty}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {questions.map((_, i) => (
                <button key={i} onClick={() => goToQuestion(i)}
                  className={`transition-all cursor-pointer rounded-full ${
                    i === currentQ        ? 'w-5 h-2.5 bg-[#0F766E]' :
                    answeredSet.has(questions[i].id) ? 'w-2.5 h-2.5 bg-[#0F766E]' :
                                           'w-2.5 h-2.5 bg-[#E8E4DD]'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            <p className="text-base font-medium text-[#1C1C1C] leading-relaxed">{question.text}</p>

            {hasOptions ? (
              <div className="space-y-2 mt-6">
                {(question.options ?? []).map((option, optIdx) => {
                  const isSelected = answers[question.id] === optIdx
                  return (
                    <button key={optIdx}
                      onClick={() => setAnswers(p => ({ ...p, [question.id]: optIdx }))}
                      className={`w-full text-left flex items-center gap-3 border rounded-xl px-4 py-3 text-sm transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                          : 'bg-white border-[#E8E4DD] text-[#1C1C1C] hover:border-[#0F766E]/40 hover:bg-[#F0FDFA]/50'
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-lg text-xs font-medium inline-flex items-center justify-center flex-shrink-0 transition-colors ${
                        isSelected ? 'bg-[#0F766E] text-white' : 'bg-[#F5F3EF] text-[#6B6B6B]'
                      }`}>
                        {OPTION_LABELS[optIdx]}
                      </span>
                      {option}
                    </button>
                  )
                })}
              </div>
            ) : isCoding ? (
              <div className="mt-5 space-y-2.5">
                <div className="rounded-xl overflow-hidden border border-[#27272A] bg-[#111113]">
                  <div className="flex items-center justify-between px-3.5 py-2 bg-[#18181B] border-b border-[#27272A]">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#E5E7EB]">
                      <Code2 className="w-3.5 h-3.5 text-[#2DD4BF]" />JavaScript Sandbox
                    </span>
                    <div className="flex items-center gap-2">
                      {question.starterCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setAnswers(p => {
                              const next = { ...p }
                              delete next[question.id]
                              return next
                            })
                            setCodeOutput(null)
                          }}
                          className="flex items-center gap-1 text-[11px] text-white/60 hover:text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRunCode}
                        className="flex items-center gap-1 bg-[#0F766E] hover:bg-[#115E59] text-white text-[11px] font-medium px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        <Play className="w-3 h-3" />Run Code
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={currentCode}
                    onChange={e => setAnswers(p => ({ ...p, [question.id]: e.target.value }))}
                    onKeyDown={handleCodeTab}
                    spellCheck={false}
                    rows={10}
                    placeholder="// Write your solution here..."
                    className="w-full bg-[#111113] text-[#F4F4F5] font-mono text-xs leading-relaxed p-3.5 focus:outline-none resize-y"
                  />
                </div>
                {codeOutput && (
                  <div className="rounded-xl bg-[#18181B] border border-[#27272A] p-3 text-xs font-mono">
                    <p className="text-[10px] uppercase tracking-wider text-white/50 mb-1">Console Output</p>
                    {codeOutput.logs.map((line, i) => (
                      <p key={i} className="text-[#34D399] whitespace-pre-wrap">{line}</p>
                    ))}
                    {codeOutput.error && (
                      <p className="text-[#F87171] whitespace-pre-wrap">{codeOutput.error}</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6">
                <p className="text-xs text-[#6B6B6B] mb-2">Your Answer</p>
                <textarea
                  value={typeof answers[question.id] === 'string' ? String(answers[question.id]) : ''}
                  onChange={e => setAnswers(p => ({ ...p, [question.id]: e.target.value }))}
                  placeholder="Type your answer here..."
                  rows={5}
                  className="w-full border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none"
                />
              </div>
            )}

            {isQuestionAnswered(question, answers[question.id]) && (
              <div className="mt-4 flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-4 py-2.5">
                <CheckCircle className="w-4 h-4 text-[#16A34A] flex-shrink-0" strokeWidth={1.5} />
                <p className="text-xs text-[#16A34A] font-medium">Answer recorded</p>
              </div>
            )}
            {submitError && (
              <p className="mt-3 text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {submitError}
              </p>
            )}
          </div>

          <div className="p-5 border-t border-[#E8E4DD] flex items-center justify-between">
            <button
              onClick={() => goToQuestion(Math.max(0, currentQ - 1))}
              disabled={currentQ === 0}
              className="flex items-center gap-1.5 text-sm text-[#6B6B6B] hover:text-[#1C1C1C] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} /> Previous
            </button>
            {currentQ < total - 1 ? (
              <button
                onClick={() => goToQuestion(Math.min(total - 1, currentQ + 1))}
                className="flex items-center gap-1.5 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="flex items-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                {submitting ? 'Submitting…' : 'Submit Assessment'}
              </button>
            )}
          </div>
        </div>

        {/* ── RIGHT PANEL — Overview ── */}
        <div className="flex-1 overflow-y-auto bg-[#FAF8F5] p-8">
          <div className="max-w-lg mx-auto space-y-4">
            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-[#1C1C1C] mb-4 flex items-center gap-2">
                <List className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />Question Navigator
              </h3>
              <div className="flex flex-wrap gap-2">
                {questions.map((q, i) => {
                  const isAnswered = answeredSet.has(q.id)
                  const isCurrent = i === currentQ
                  return (
                    <button key={i} onClick={() => goToQuestion(i)}
                      className={`w-9 h-9 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
                        isCurrent  ? 'ring-2 ring-[#0F766E] bg-white text-[#0F766E] border-[#0F766E]' :
                        isAnswered ? 'bg-[#0F766E] text-white border-[#0F766E]' :
                                     'bg-white border-[#E8E4DD] text-[#6B6B6B] hover:border-[#0F766E]/40'
                      }`}
                    >
                      {i + 1}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-[#6B6B6B]">Progress</span>
                <span className="text-xs font-medium text-[#1C1C1C]">{answeredCount}/{total}</span>
              </div>
              <div className="h-2 bg-[#F5F3EF] rounded-full overflow-hidden">
                <div className="h-full bg-[#0F766E] rounded-full transition-all duration-500"
                  style={{ width: `${total > 0 ? (answeredCount / total) * 100 : 0}%` }} />
              </div>
            </div>

            <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="w-4 h-4 text-[#D97706]" strokeWidth={1.5} />
                <span className="text-xs font-medium text-[#D97706]">Time Remaining</span>
              </div>
              <p className={`text-2xl font-bold font-mono tabular-nums ${isWarning ? 'text-[#DC2626]' : 'text-[#1C1C1C]'}`}>
                {formatTime(timeLeft)}
              </p>
              {isWarning && (
                <p className="text-xs text-[#DC2626] mt-1">Less than 5 minutes remaining!</p>
              )}
            </div>

            <div className="bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl p-4">
              <p className="text-xs font-medium text-[#0F766E] mb-1">Tips</p>
              <ul className="text-xs text-[#0F766E]/80 space-y-0.5 list-disc list-inside">
                <li>Answer all questions before submitting</li>
                <li>You can go back and change answers</li>
                <li>Assessment auto-submits when time runs out</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Page Wrapper (needed for useSearchParams) ─────────────────────────────────

export default function AssessmentRoomPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
      </div>
    }>
      <AssessmentRoom assessmentId={params.id} />
    </Suspense>
  )
}
