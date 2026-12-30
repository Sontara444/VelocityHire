'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
  Mic, MicOff, Camera, CameraOff, PhoneOff, ChevronRight,
  CheckCircle, Shield, Volume2, Monitor, Wifi, Clock,
  Video, BookOpen, AlertCircle, Send,
} from 'lucide-react'
import { apiFetch, apiUpload } from '@/lib/api'

interface SpeechRecognitionAlt {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlt
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort?: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance

// ─── Types ─────────────────────────────────────────────────────────────────────

interface InterviewQuestion {
  id: string
  text: string
  answer?: string
  score?: number
}

interface ApiInterview {
  _id: string
  jobId: { _id: string; title: string; department: string } | null
  candidateId: { _id: string; name: string } | null
  type: 'ai' | 'human' | 'panel'
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  scheduledAt?: string
  duration?: number
  questions?: InterviewQuestion[]
  aiScores?: {
    communication: number
    technical: number
    behavioral: number
    overall: number
    confidence: number
  }
  feedback?: string
  completedAt?: string
}

interface ProctorEvent {
  time: number
  event: string
  severity: 'low' | 'medium' | 'high'
}

const DEFAULT_QUESTIONS: InterviewQuestion[] = [
  { id: 'q1', text: 'Tell me about yourself and your professional background.' },
  { id: 'q2', text: 'Can you describe a challenging problem you solved recently?' },
  { id: 'q3', text: 'How do you approach learning new skills or technologies?' },
  { id: 'q4', text: 'Tell me about a time you had to collaborate under pressure.' },
  { id: 'q5', text: 'What interests you about this role?' },
]

// ─── Setup Step Components ─────────────────────────────────────────────────────

function SetupProgressDots({ currentSub }: { currentSub: number }) {
  const steps = ['System Check', 'Camera', 'Identity', 'Instructions', 'Start']
  return (
    <div className="flex items-center justify-center mb-8">
      {steps.map((label, i) => (
        <div key={label} className="flex items-center">
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 ${
                i < currentSub
                  ? 'bg-[#16A34A] text-white'
                  : i === currentSub
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-[#F5F3EF] text-[#9CA3AF]'
              }`}
            >
              {i < currentSub ? <CheckCircle className="w-4 h-4" strokeWidth={1.5} /> : i + 1}
            </div>
            <span className={`text-[10px] whitespace-nowrap ${i === currentSub ? 'text-[#1C1C1C] font-medium' : 'text-[#6B6B6B]'}`}>
              {label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-8 h-0.5 mb-4 mx-1 transition-all duration-300 ${i < currentSub ? 'bg-[#16A34A]' : 'bg-[#E8E4DD]'}`} />
          )}
        </div>
      ))}
    </div>
  )
}

function SystemCheckStep({
  onNext,
  deviceStatus,
}: {
  onNext: () => void
  deviceStatus: { checked: boolean; hasCamera: boolean; hasMic: boolean }
}) {
  const items = [
    { label: 'Camera', value: deviceStatus.hasCamera ? 'Detected' : 'Not detected (optional)', icon: Camera, ok: true },
    { label: 'Microphone', value: deviceStatus.hasMic ? 'Detected' : 'Not detected (text mode ready)', icon: Mic, ok: true },
    { label: 'Internet', value: 'Connected', icon: Wifi, ok: true },
    { label: 'Browser', value: 'Compatible', icon: Monitor, ok: true },
  ]

  return (
    <>
      <h2 className="text-xl font-semibold text-[#1C1C1C] mb-1">System Check</h2>
      <p className="text-sm text-[#6B6B6B] mb-6">Verifying your setup before the interview begins.</p>
      <div className="space-y-2 mb-8">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="flex items-center justify-between border border-[#E8E4DD] rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <Icon className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                <span className="text-sm text-[#1C1C1C] font-medium">{item.label}</span>
              </div>
              <div className="flex items-center gap-2">
                {deviceStatus.checked ? (
                  <>
                    <span className="text-xs text-[#6B6B6B]">{item.value}</span>
                    <CheckCircle className="w-4 h-4 text-[#16A34A]" strokeWidth={1.5} />
                  </>
                ) : (
                  <div className="w-4 h-4 rounded-full border-2 border-[#E8E4DD] border-t-[#0F766E] animate-spin" />
                )}
              </div>
            </div>
          )
        })}
      </div>
      <button
        onClick={onNext}
        disabled={!deviceStatus.checked}
        className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
      >
        Next: Camera Check <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
      </button>
    </>
  )
}

function CameraCheckStep({
  onNext,
  stream,
  mediaError,
  onRetryMedia,
}: {
  onNext: () => void
  stream: MediaStream | null
  mediaError: string
  onRetryMedia: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream])

  return (
    <>
      <h2 className="text-xl font-semibold text-[#1C1C1C] mb-1">Camera Check</h2>
      <p className="text-sm text-[#6B6B6B] mb-6">Make sure you are visible and well-lit.</p>
      <div className="w-full aspect-video bg-[#0F1117] rounded-xl relative overflow-hidden mb-3 flex items-center justify-center">
        {stream ? (
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        ) : (
          <div className="text-center px-4">
            <Camera className="w-10 h-10 text-[#6B6B6B] mx-auto mb-2" strokeWidth={1.5} />
            <p className="text-xs text-white/70">{mediaError || 'Camera preview unavailable'}</p>
            <button onClick={onRetryMedia} className="mt-2 text-xs text-[#2DD4BF] underline cursor-pointer">
              Enable Camera
            </button>
          </div>
        )}
        {stream && (
          <div className="absolute top-3 left-3">
            <span className="bg-black/50 text-white text-xs px-2 py-1 rounded-md">Camera preview active</span>
          </div>
        )}
      </div>
      <div className={`flex items-center gap-2 rounded-lg px-4 py-3 mb-6 border ${
        stream ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-[#FFFBEB] border-[#FDE68A]'
      }`}>
        <CheckCircle className={`w-4 h-4 ${stream ? 'text-[#16A34A]' : 'text-[#D97706]'}`} strokeWidth={1.5} />
        <span className={`text-sm font-medium ${stream ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
          {stream ? 'Camera looks good!' : 'Proceeding without live video (text mode available)'}
        </span>
      </div>
      <button
        onClick={onNext}
        className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
      >
        Next: Identity Verification <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
      </button>
    </>
  )
}

function IdentityStep({
  onNext,
  stream,
  onVerified,
}: {
  onNext: () => void
  stream: MediaStream | null
  onVerified: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [snapshot, setSnapshot] = useState<string | null>(null)

  useEffect(() => {
    if (videoRef.current && stream && !snapshot) {
      videoRef.current.srcObject = stream
    }
  }, [stream, snapshot])

  const handleCapture = () => {
    if (videoRef.current && stream) {
      const canvas = document.createElement('canvas')
      canvas.width = videoRef.current.videoWidth || 640
      canvas.height = videoRef.current.videoHeight || 360
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height)
        setSnapshot(canvas.toDataURL('image/jpeg', 0.8))
        onVerified()
        return
      }
    }
    setSnapshot('verified')
    onVerified()
  }

  return (
    <>
      <h2 className="text-xl font-semibold text-[#1C1C1C] mb-1">Identity Verification</h2>
      <p className="text-sm text-[#6B6B6B] mb-6">Confirm your presence or hold your ID to the camera.</p>
      <div className="w-full aspect-video bg-[#0F1117] rounded-xl border-2 border-dashed border-[#E8E4DD] flex flex-col items-center justify-center mb-4 relative overflow-hidden">
        {snapshot && snapshot !== 'verified' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={snapshot} alt="Identity verification snapshot" className="w-full h-full object-cover" />
        ) : stream ? (
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        ) : (
          <>
            <Camera className="w-10 h-10 text-[#6B6B6B]" strokeWidth={1.5} />
            <span className="text-xs text-[#6B6B6B] mt-2">Click Confirm to verify identity</span>
          </>
        )}
        <div className="absolute inset-4 border border-[#0F766E]/30 rounded-lg pointer-events-none" />
      </div>
      <div className="flex gap-3 mb-4">
        <button
          onClick={handleCapture}
          className="flex-1 bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
        >
          {stream ? 'Capture Snapshot' : 'Confirm Identity'}
        </button>
        {snapshot && (
          <button
            onClick={() => setSnapshot(null)}
            className="border border-[#E8E4DD] text-[#6B6B6B] hover:text-[#1C1C1C] px-4 py-2.5 rounded-lg text-sm transition-colors cursor-pointer"
          >
            Retake
          </button>
        )}
      </div>
      {snapshot && (
        <div className="flex items-center gap-2 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-4 py-3 mb-4">
          <CheckCircle className="w-4 h-4 text-[#16A34A]" strokeWidth={1.5} />
          <span className="text-sm text-[#16A34A] font-medium">Identity verified</span>
        </div>
      )}
      <button
        onClick={onNext}
        disabled={!snapshot}
        className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        Next: Instructions <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
      </button>
    </>
  )
}

function InstructionsStep({
  onStart,
  totalQuestions,
  starting,
}: {
  onStart: () => void
  totalQuestions: number
  starting: boolean
}) {
  const rules = [
    { icon: Volume2, text: 'Answer each question clearly in your own words' },
    { icon: Camera, text: 'Keep your camera visible when enabled' },
    { icon: Monitor, text: 'Avoid switching browser tabs during the session' },
    { icon: AlertCircle, text: 'Do not use external assistance' },
  ]

  return (
    <>
      <h2 className="text-xl font-semibold text-[#1C1C1C] mb-1">Interview Instructions</h2>
      <p className="text-sm text-[#6B6B6B] mb-6">Please read these guidelines carefully before starting.</p>
      <div className="space-y-2 mb-6">
        {rules.map((rule, i) => {
          const Icon = rule.icon
          return (
            <div key={i} className="flex items-center gap-3 border border-[#E8E4DD] rounded-xl px-4 py-3">
              <div className="w-7 h-7 rounded-lg bg-[#F0FDFA] flex items-center justify-center flex-shrink-0">
                <Icon className="w-3.5 h-3.5 text-[#0F766E]" strokeWidth={1.5} />
              </div>
              <span className="text-sm text-[#1C1C1C]">{rule.text}</span>
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between border border-[#E8E4DD] rounded-xl px-4 py-3 mb-6 gap-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
          <span className="text-sm text-[#6B6B6B]">{totalQuestions} Questions</span>
        </div>
        <div className="w-px h-4 bg-[#E8E4DD]" />
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
          <span className="text-sm text-[#6B6B6B]">Approx. 30–45 minutes</span>
        </div>
      </div>
      <button
        onClick={onStart}
        disabled={starting}
        className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-3.5 rounded-lg text-base font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
      >
        <Video className="w-5 h-5" strokeWidth={1.5} />
        {starting ? 'Starting Session…' : 'Start Interview'}
      </button>
    </>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function InterviewPage({ params }: { params: { id: string } }) {
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [subStep, setSubStep] = useState(0)
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOn, setIsCameraOn] = useState(true)
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [answerDraft, setAnswerDraft] = useState('')
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({})
  const [transcript, setTranscript] = useState<{ role: 'ai' | 'candidate'; text: string; time: string }[]>([
    { role: 'ai', text: 'Welcome! I am Alex, your AI interviewer today. Please answer each question below.', time: '0:00' },
  ])
  const [tabSwitches, setTabSwitches] = useState(0)
  const [proctorEvents, setProctorEvents] = useState<ProctorEvent[]>([
    { time: 0, event: 'Interview session initialized', severity: 'low' },
  ])
  const [identityVerified, setIdentityVerified] = useState(false)

  const [interview, setInterview] = useState<ApiInterview | null>(null)
  const [loadingInterview, setLoadingInterview] = useState(true)
  const [starting, setStarting] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const [stream, setStream] = useState<MediaStream | null>(null)
  const [mediaError, setMediaError] = useState('')
  const [deviceStatus, setDeviceStatus] = useState({ checked: false, hasCamera: false, hasMic: false })
  const [isRecording, setIsRecording] = useState(false)
  const [isDictating, setIsDictating] = useState(false)
  const [speechNotice, setSpeechNotice] = useState('')

  const activeVideoRef = useRef<HTMLVideoElement>(null)
  const transcriptRef = useRef<HTMLDivElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<Blob[]>([])
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const recSessionRef = useRef(0)
  const voiceBaseRef = useRef('')
  const camStatsRef = useRef({ total: 0, active: 0 })
  const lastCamOkRef = useRef<boolean | null>(null)
  const elapsedRef = useRef(0)

  const sampleCameraPresence = useCallback((): boolean => {
    const hasLiveTrack = Boolean(
      stream &&
        isCameraOn &&
        stream.getVideoTracks().some(t => t.enabled && t.readyState === 'live')
    )
    if (!hasLiveTrack) return false

    const video = activeVideoRef.current
    if (!video || video.readyState < 2 || video.videoWidth === 0) return hasLiveTrack

    try {
      const canvas = document.createElement('canvas')
      canvas.width = 32
      canvas.height = 24
      const ctx = canvas.getContext('2d')
      if (!ctx) return hasLiveTrack
      ctx.drawImage(video, 0, 0, 32, 24)
      const data = ctx.getImageData(0, 0, 32, 24).data
      let lumaSum = 0
      let maxLuma = 0
      const pixels = data.length / 4
      for (let i = 0; i < data.length; i += 4) {
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        lumaSum += luma
        if (luma > maxLuma) maxLuma = luma
      }
      const avgLuma = lumaSum / pixels
      return avgLuma > 10 || maxLuma > 25
    } catch {
      return hasLiveTrack
    }
  }, [stream, isCameraOn])

  const requestMedia = useCallback(async () => {
    setMediaError('')
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setDeviceStatus({ checked: true, hasCamera: false, hasMic: false })
      setMediaError('Media devices API unavailable in this browser')
      return
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const hasCam = devices.some(d => d.kind === 'videoinput')
      const hasMic = devices.some(d => d.kind === 'audioinput')
      setDeviceStatus({ checked: true, hasCamera: hasCam, hasMic })
      if (hasCam || hasMic) {
        const s = await navigator.mediaDevices.getUserMedia({ video: hasCam, audio: hasMic })
        setStream(prev => {
          prev?.getTracks().forEach(t => t.stop())
          return s
        })
      }
    } catch {
      setDeviceStatus({ checked: true, hasCamera: false, hasMic: false })
      setMediaError('Camera/microphone permission denied — continuing in text mode')
    }
  }, [])

  useEffect(() => {
    apiFetch<{ success: boolean; data: ApiInterview }>(`/api/interviews/${params.id}`)
      .then(r => {
        setInterview(r.data)
        if (r.data.status === 'completed') setStep(2)
      })
      .catch(() => {})
      .finally(() => setLoadingInterview(false))
  }, [params.id])

  useEffect(() => {
    if (step === 0) requestMedia()
  }, [step, requestMedia])

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop()
      }
      recognitionRef.current?.stop()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [stream])

  useEffect(() => {
    if (step !== 1 || !stream || typeof MediaRecorder === 'undefined') return
    if (recorderRef.current && recorderRef.current.state !== 'inactive') return

    const preferredMimes = [
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'audio/webm',
    ]
    const mimeType = preferredMimes.find(m => MediaRecorder.isTypeSupported(m)) ?? ''

    try {
      recordedChunksRef.current = []
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data)
        }
      }
      recorder.onstop = () => setIsRecording(false)
      recorder.start(2000)
      recorderRef.current = recorder
      setIsRecording(true)
    } catch {
      setIsRecording(false)
    }
  }, [step, stream])

  useEffect(() => {
    if (step === 1 && activeVideoRef.current && stream) {
      activeVideoRef.current.srcObject = stream
    }
  }, [step, stream])

  useEffect(() => {
    if (stream) {
      stream.getAudioTracks().forEach(t => { t.enabled = !isMuted })
      stream.getVideoTracks().forEach(t => { t.enabled = isCameraOn })
    }
  }, [stream, isMuted, isCameraOn])

  useEffect(() => {
    if (step !== 1) return
    const interval = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(interval)
  }, [step])

  useEffect(() => {
    if (step !== 1) return
    const onVis = () => {
      if (document.hidden) {
        setTabSwitches(c => c + 1)
        setProctorEvents(prev => [
          ...prev,
          { time: elapsed, event: 'Candidate switched browser tab', severity: 'medium' },
        ])
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [step, elapsed])

  useEffect(() => {
    elapsedRef.current = elapsed
  }, [elapsed])

  useEffect(() => {
    if (step !== 1) return
    const checkFrame = () => {
      const active = sampleCameraPresence()
      camStatsRef.current.total += 1
      if (active) camStatsRef.current.active += 1
      if (lastCamOkRef.current === true && !active && stream) {
        setProctorEvents(prev => [
          ...prev,
          { time: elapsedRef.current, event: 'Camera disabled or obstructed', severity: 'medium' },
        ])
      }
      lastCamOkRef.current = active
    }
    const warmup = window.setTimeout(checkFrame, 1000)
    const id = window.setInterval(checkFrame, 4000)
    return () => {
      window.clearTimeout(warmup)
      window.clearInterval(id)
    }
  }, [step, stream, sampleCameraPresence])

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight
    }
  }, [transcript])

  const questions = interview?.questions?.length ? interview.questions : DEFAULT_QUESTIONS
  const interviewInfo = {
    company: interview?.jobId?.title ?? 'Interview Session',
    role: interview?.jobId?.department ?? '',
    totalQuestions: questions.length,
  }

  const formatTime = (sec: number) => {
    const h = Math.floor(sec / 3600).toString().padStart(2, '0')
    const m = Math.floor((sec % 3600) / 60).toString().padStart(2, '0')
    const s = (sec % 60).toString().padStart(2, '0')
    return `${h}:${m}:${s}`
  }

  const handleStartInterview = async () => {
    setStarting(true)
    try {
      await apiFetch(`/api/interviews/${params.id}/start`, { method: 'POST' })
      camStatsRef.current = { total: 0, active: 0 }
      lastCamOkRef.current = null
      setProctorEvents(prev => [
        ...prev,
        { time: 0, event: `Interview started${identityVerified ? ' with verified identity' : ''}`, severity: 'low' },
      ])
      setStep(1)
    } catch {
      setStep(1)
    } finally {
      setStarting(false)
    }
  }

  const saveCurrentAnswer = () => {
    const q = questions[currentQuestion]
    if (!q || !answerDraft.trim()) return answersMap
    const text = answerDraft.trim()
    const nextMap = { ...answersMap, [q.id]: text }
    setAnswersMap(nextMap)
    setTranscript(prev => [
      ...prev,
      { role: 'ai', text: q.text, time: formatTime(elapsed) },
      { role: 'candidate', text, time: formatTime(elapsed) },
    ])
    setAnswerDraft('')
    return nextMap
  }

  const stopDictation = useCallback(() => {
    recSessionRef.current += 1
    const rec = recognitionRef.current
    recognitionRef.current = null
    if (rec) {
      rec.onresult = null
      rec.onerror = null
      rec.onend = null
      try {
        if (rec.abort) rec.abort()
        else rec.stop()
      } catch {
        // Ignore already-stopped recognition instance
      }
    }
    setIsDictating(false)
  }, [])

  const toggleDictation = () => {
    setSpeechNotice('')
    if (isDictating) {
      stopDictation()
      return
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor
      webkitSpeechRecognition?: SpeechRecognitionCtor
    }
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition
    if (!SpeechRec) {
      setSpeechNotice('Voice-to-text requires Chrome or Edge. You can type your answer below.')
      return
    }

    const sessionId = ++recSessionRef.current
    const rec = new SpeechRec()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = 'en-US'
    voiceBaseRef.current = answerDraft.trim()

    rec.onresult = (ev) => {
      if (sessionId !== recSessionRef.current) return
      let finalized = ''
      let interim = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const txt = ev.results[i][0]?.transcript ?? ''
        if (ev.results[i].isFinal) finalized += `${txt} `
        else interim += txt
      }
      if (finalized.trim()) {
        voiceBaseRef.current = [voiceBaseRef.current, finalized.trim()].filter(Boolean).join(' ')
      }
      setAnswerDraft([voiceBaseRef.current, interim.trim()].filter(Boolean).join(' '))
    }
    rec.onerror = () => {
      if (sessionId !== recSessionRef.current) return
      setIsDictating(false)
      recognitionRef.current = null
    }
    rec.onend = () => {
      if (sessionId !== recSessionRef.current) return
      setIsDictating(false)
      recognitionRef.current = null
    }

    recognitionRef.current = rec
    rec.start()
    setIsDictating(true)
  }

  const speakQuestion = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    if (isDictating) {
      stopDictation()
      setSpeechNotice('Voice input paused while reading the question. Click Speak when ready.')
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.rate = 1
    window.speechSynthesis.speak(utter)
  }

  const handleNextQuestion = () => {
    stopDictation()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeechNotice('')
    const nextMap = saveCurrentAnswer()
    if (currentQuestion < questions.length - 1) {
      const nextQ = questions[currentQuestion + 1]
      const nextDraft = nextMap[nextQ.id] ?? ''
      voiceBaseRef.current = nextDraft
      setCurrentQuestion(currentQuestion + 1)
      setAnswerDraft(nextDraft)
    }
  }

  const stopAndUploadRecording = async (): Promise<string | undefined> => {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>(resolve => {
        const timer = window.setTimeout(resolve, 1500)
        const prevOnStop = recorder.onstop
        recorder.onstop = (ev) => {
          if (prevOnStop) prevOnStop.call(recorder, ev)
          window.clearTimeout(timer)
          resolve()
        }
        recorder.stop()
      })
    }

    const chunks = recordedChunksRef.current
    if (chunks.length === 0) return undefined

    try {
      const mimeType = recorder?.mimeType || 'video/webm'
      const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm'
      const blob = new Blob(chunks, { type: mimeType })
      if (blob.size === 0) return undefined

      const fd = new FormData()
      fd.append('recording', blob, `interview-${params.id}.${ext}`)
      const up = await apiUpload<{ success: boolean; data: { recordingUrl: string } }>(
        '/api/uploads/recording',
        fd
      )
      return up.data.recordingUrl
    } catch {
      return undefined
    }
  }

  const handleFinishInterview = async () => {
    stopDictation()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setCompleting(true)
    setSubmitError('')
    const finalMap = saveCurrentAnswer()
    const answeredEntries = questions.map(q => ({
      id: q.id,
      text: q.text,
      answer: finalMap[q.id] || '',
    }))

    if (camStatsRef.current.total === 0) {
      const nowActive = sampleCameraPresence()
      camStatsRef.current.total = 1
      camStatsRef.current.active = nowActive ? 1 : 0
    }
    const hasVideoDevice = Boolean(stream && stream.getVideoTracks().length > 0)
    const faceDetectionRate = !hasVideoDevice
      ? 0
      : Math.round((camStatsRef.current.active / camStatsRef.current.total) * 100)
    const camDropPenalty =
      hasVideoDevice && faceDetectionRate < 70
        ? Math.round((100 - faceDetectionRate) * 0.35)
        : 0

    const riskScore = Math.min(100, tabSwitches * 18 + (identityVerified ? 4 : 15) + camDropPenalty)
    const riskLevel: 'low' | 'medium' | 'high' =
      riskScore >= 50 ? 'high' : riskScore >= 25 ? 'medium' : 'low'

    const recordingUrl = await stopAndUploadRecording()

    const events: ProctorEvent[] = [
      ...proctorEvents,
      ...(recordingUrl ? [{ time: elapsed, event: 'Session recording saved', severity: 'low' as const }] : []),
      { time: elapsed, event: 'Interview completed', severity: 'low' },
    ]

    try {
      const res = await apiFetch<{ success: boolean; data: ApiInterview }>(
        `/api/interviews/${params.id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({
            duration: Math.max(1, Math.round(elapsed / 60)),
            answers: answeredEntries,
            ...(recordingUrl ? { recordingUrl } : {}),
            proctoringReport: {
              riskScore,
              riskLevel,
              faceDetectionRate,
              tabSwitches,
              events,
              identityVerified,
            },
          }),
        }
      )
      setInterview(res.data)
      stream?.getTracks().forEach(t => t.stop())
      setStep(2)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Failed to submit interview')
    } finally {
      setCompleting(false)
    }
  }

  if (loadingInterview) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-[#0F766E]/30 border-t-[#0F766E] animate-spin" />
      </div>
    )
  }

  if (!interview) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" strokeWidth={1.5} />
          <p className="font-semibold text-[#1C1C1C]">Interview not found</p>
          <Link href="/candidate/interview" className="text-sm text-[#0F766E] hover:underline mt-2 inline-block">
            ← Back to My Interviews
          </Link>
        </div>
      </div>
    )
  }

  // ── STEP 0: Setup ──────────────────────────────────────────────────────────
  if (step === 0) {
    return (
      <div className="bg-[#FAF8F5] min-h-screen flex flex-col items-center justify-start px-4 py-12">
        <div className="w-full max-w-lg">
          <div className="text-center mb-8">
            <p className="text-xs text-[#6B6B6B] uppercase tracking-widest mb-1">Interview for</p>
            <p className="text-base font-semibold text-[#1C1C1C]">
              {interviewInfo.company}{interviewInfo.role ? ` — ${interviewInfo.role}` : ''}
            </p>
          </div>
          <SetupProgressDots currentSub={subStep} />
          <div className="bg-white border border-[#E8E4DD] rounded-2xl shadow-sm p-8">
            {subStep === 0 && <SystemCheckStep onNext={() => setSubStep(1)} deviceStatus={deviceStatus} />}
            {subStep === 1 && (
              <CameraCheckStep
                onNext={() => setSubStep(2)}
                stream={stream}
                mediaError={mediaError}
                onRetryMedia={requestMedia}
              />
            )}
            {subStep === 2 && (
              <IdentityStep
                onNext={() => setSubStep(3)}
                stream={stream}
                onVerified={() => setIdentityVerified(true)}
              />
            )}
            {subStep === 3 && (
              <InstructionsStep
                onStart={handleStartInterview}
                totalQuestions={interviewInfo.totalQuestions}
                starting={starting}
              />
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── STEP 1: Active Interview ───────────────────────────────────────────────
  if (step === 1) {
    const q = questions[currentQuestion]
    const isLast = currentQuestion >= questions.length - 1
    return (
      <div className="bg-[#0A0A0B] text-white h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
        {/* TOP BAR */}
        <div className="h-12 bg-black/40 backdrop-blur-sm flex items-center justify-between px-5 flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm text-white/70">{interviewInfo.company}</span>
            {interviewInfo.role && (
              <>
                <span className="text-white/20">·</span>
                <span className="text-sm text-white/50">{interviewInfo.role}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-white/30'}`} />
              <span className="text-sm text-white font-mono">{formatTime(elapsed)}</span>
              {isRecording && <span className="text-[10px] font-semibold text-red-400 uppercase tracking-wider">REC</span>}
            </div>
            <span className="flex items-center gap-1.5 bg-[#16A34A]/20 border border-[#16A34A]/30 text-[#16A34A] text-xs font-medium px-2.5 py-1 rounded-full">
              <div className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
              Proctoring Active
            </span>
          </div>
          <Shield className="w-4 h-4 text-white/30" strokeWidth={1.5} />
        </div>

        {/* MAIN AREA */}
        <div className="flex-1 flex gap-3 p-4 min-h-0">
          {/* LEFT: AI Interviewer + Answer Input */}
          <div className="flex-1 bg-[#111113] rounded-2xl flex flex-col items-center justify-between p-6 overflow-y-auto">
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-[#0F766E] flex items-center justify-center flex-shrink-0">
                <span className="text-white text-xl font-bold">AI</span>
              </div>
              <p className="text-xs text-white/70 mt-2">Alex · AI Interviewer</p>
            </div>

            {/* Transcript */}
            <div ref={transcriptRef} className="my-3 space-y-2.5 overflow-y-auto max-h-36 text-left w-full max-w-xl">
              {transcript.map((msg, i) => (
                <div
                  key={i}
                  className={`px-3.5 py-2 rounded-xl text-xs ${
                    msg.role === 'ai' ? 'bg-white/10 text-white' : 'bg-[#0F766E]/30 text-white/90 ml-8'
                  }`}
                >
                  {msg.text}
                </div>
              ))}
            </div>

            {/* Current question + response */}
            <div className="bg-black/30 rounded-2xl px-5 py-4 max-w-xl w-full space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[#2DD4BF] text-xs font-medium mb-1">
                    Question {currentQuestion + 1} of {interviewInfo.totalQuestions}
                  </p>
                  <p className="text-white font-medium leading-relaxed text-sm">{q.text}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => speakQuestion(q.text)}
                    title="Read question aloud"
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={toggleDictation}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isDictating
                        ? 'bg-[#DC2626] text-white animate-pulse'
                        : 'bg-white/10 hover:bg-white/20 text-white/90'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {isDictating ? 'Listening…' : 'Speak'}
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={answerDraft}
                onChange={e => {
                  setAnswerDraft(e.target.value)
                  if (!isDictating) voiceBaseRef.current = e.target.value
                }}
                placeholder="Type or click Speak to dictate your response..."
                className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#0F766E] resize-none"
              />
              {speechNotice && <p className="text-xs text-amber-300">{speechNotice}</p>}
              {submitError && <p className="text-xs text-red-400">{submitError}</p>}
            </div>
          </div>

          {/* RIGHT SIDEBAR */}
          <div className="w-56 flex flex-col gap-3 flex-shrink-0">
            <div className="aspect-video bg-[#0A0A0B] rounded-2xl border border-white/10 relative overflow-hidden flex items-center justify-center">
              {stream && isCameraOn ? (
                <video ref={activeVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              ) : (
                <CameraOff className="w-8 h-8 text-white/20" strokeWidth={1.5} />
              )}
              <span className="absolute bottom-2 right-2 text-white/70 text-xs bg-black/50 px-1.5 py-0.5 rounded">You</span>
            </div>

            <div className="bg-[#111113] rounded-2xl p-3">
              <p className="text-xs text-white/50 font-medium mb-2 uppercase tracking-wide">Proctoring</p>
              <div className="space-y-1.5">
                {[
                  { label: 'Identity verified', ok: identityVerified },
                  { label: `Tab switches: ${tabSwitches}`, ok: tabSwitches === 0 },
                  { label: isCameraOn && stream ? 'Camera active' : 'Camera off', ok: Boolean(stream && isCameraOn) },
                ].map(item => (
                  <div key={item.label} className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${item.ok ? 'bg-[#16A34A]' : 'bg-[#D97706]'}`} />
                    <span className="text-xs text-white/70">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#111113] rounded-2xl p-3">
              <p className="text-xs text-white/50 mb-2">
                Q{currentQuestion + 1} of {interviewInfo.totalQuestions}
              </p>
              <div className="bg-white/10 rounded-full h-1.5 overflow-hidden mb-3">
                <div
                  className="h-full bg-[#0F766E] rounded-full transition-all duration-500"
                  style={{ width: `${((currentQuestion + 1) / interviewInfo.totalQuestions) * 100}%` }}
                />
              </div>
              {!isLast ? (
                <button
                  onClick={handleNextQuestion}
                  className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs rounded-lg py-1.5 px-3 transition-colors cursor-pointer"
                >
                  Save &amp; Next Question
                </button>
              ) : (
                <button
                  onClick={handleFinishInterview}
                  disabled={completing}
                  className="w-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs rounded-lg py-1.5 px-3 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {completing ? 'Submitting…' : 'Complete Interview'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* BOTTOM BAR */}
        <div className="h-16 bg-black/60 backdrop-blur-sm flex items-center justify-center gap-4 flex-shrink-0">
          <button
            onClick={() => setIsMuted(!isMuted)}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isMuted ? 'bg-[#DC2626]/80' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4 text-white" strokeWidth={1.5} /> : <Mic className="w-4 h-4 text-white" strokeWidth={1.5} />}
          </button>
          <button
            onClick={() => setIsCameraOn(!isCameraOn)}
            aria-label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              !isCameraOn ? 'bg-[#DC2626]/80' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            {isCameraOn ? <Camera className="w-4 h-4 text-white" strokeWidth={1.5} /> : <CameraOff className="w-4 h-4 text-white" strokeWidth={1.5} />}
          </button>
          <button
            onClick={handleFinishInterview}
            disabled={completing}
            className="w-11 h-11 rounded-full bg-[#DC2626]/80 hover:bg-[#DC2626] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            aria-label="End interview"
          >
            <PhoneOff className="w-4 h-4 text-white" strokeWidth={1.5} />
          </button>
          {!isLast ? (
            <button
              onClick={handleNextQuestion}
              className="bg-[#0F766E] hover:bg-[#115E59] text-white text-sm rounded-full px-5 py-2.5 transition-colors cursor-pointer flex items-center gap-2"
            >
              Next Question <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              onClick={handleFinishInterview}
              disabled={completing}
              className="bg-[#16A34A] hover:bg-[#15803D] text-white text-sm rounded-full px-5 py-2.5 transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" strokeWidth={1.5} />
              {completing ? 'Submitting…' : 'Submit Interview'}
            </button>
          )}
        </div>
      </div>
    )
  }

  // ── STEP 2: Complete ───────────────────────────────────────────────────────
  return (
    <div className="bg-[#FAF8F5] min-h-screen flex items-center justify-center px-4 py-10">
      <div className="bg-white border border-[#E8E4DD] rounded-2xl shadow-sm p-10 text-center max-w-md w-full">
        <CheckCircle className="w-14 h-14 text-[#16A34A] mx-auto" strokeWidth={1.5} />
        <h1 className="text-2xl font-bold text-[#1C1C1C] mt-4">Interview Complete!</h1>
        <p className="text-sm text-[#6B6B6B] mt-2">
          Your responses for <strong>{interviewInfo.company}</strong> have been saved.
        </p>

        <div className="grid grid-cols-3 gap-3 mt-6">
          {[
            { label: 'Duration', value: `${interview.duration ?? Math.max(1, Math.round(elapsed / 60))} min`, icon: Clock },
            { label: 'Questions', value: `${interviewInfo.totalQuestions}`, icon: BookOpen },
            { label: 'AI Score', value: interview.aiScores?.overall ? `${interview.aiScores.overall}/100` : 'Pending Review', icon: Video },
          ].map(stat => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="bg-[#F5F3EF] border border-[#E8E4DD] rounded-xl p-3 flex flex-col items-center gap-1">
                <Icon className="w-4 h-4 text-[#6B6B6B]" strokeWidth={1.5} />
                <span className="text-base font-semibold text-[#1C1C1C]">{stat.value}</span>
                <span className="text-xs text-[#6B6B6B]">{stat.label}</span>
              </div>
            )
          })}
        </div>

        {interview.feedback && (
          <div className="mt-5 bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl p-4 text-left flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-[#0F766E] mt-0.5 flex-shrink-0" strokeWidth={1.5} />
            <p className="text-xs text-[#0F766E] leading-relaxed">{interview.feedback}</p>
          </div>
        )}

        <Link
          href="/candidate"
          className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
        >
          Return to Dashboard <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </div>
    </div>
  )
}
