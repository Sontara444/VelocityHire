export type UserRole = 'recruiter' | 'candidate' | 'admin'
export type JobStatus = 'draft' | 'active' | 'closed' | 'paused'
export type ApplicationStage = 'applied' | 'screened' | 'assessment' | 'interview' | 'shortlisted' | 'hired' | 'rejected'
export type AssessmentType = 'coding' | 'mcq' | 'aptitude' | 'behavioral'
export type InterviewType = 'ai' | 'human' | 'panel'
export type InterviewStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
export type RiskLevel = 'low' | 'medium' | 'high'

export interface User {
  id: string
  email: string
  name: string
  role: UserRole
  organizationId?: string
  avatar?: string
  createdAt: string
}

export interface Organization {
  id: string
  name: string
  domain: string
  plan: 'starter' | 'growth' | 'enterprise'
  logo?: string
  recruiterCount: number
  jobCount: number
}

export interface Job {
  id: string
  title: string
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'remote' | 'contract'
  salary: { min: number; max: number; currency: string }
  status: JobStatus
  applicants: number
  screened: number
  shortlisted: number
  skills: string[]
  postedAt: string
  description: string
}

export interface Candidate {
  id: string
  name: string
  email: string
  initials: string
  role: string
  stage: ApplicationStage
  aiScore: number
  resumeScore: number
  assessmentScore: number
  interviewScore: number
  overallScore: number
  skills: string[]
  experience: number
  location: string
  appliedAt: string
  status: 'active' | 'rejected' | 'hired'
}

export interface AIScores {
  resume: number
  assessment: number
  interview: number
  communication: number
  technical: number
  behavioral: number
  overall: number
}

export interface ProctoringEvent {
  time: string
  event: string
  severity: 'info' | 'warning' | 'critical'
}

export interface ProctoringReport {
  riskScore: number
  riskLevel: RiskLevel
  faceDetectionRate: number
  tabSwitches: number
  events: ProctoringEvent[]
  recommendation: string
}

export interface Assessment {
  id: string
  title: string
  type: AssessmentType
  company: string
  timeLimit: number
  questionCount: number
  difficulty: 'easy' | 'medium' | 'hard'
  dueDate: string
  status: 'pending' | 'completed' | 'expired'
  score?: number
}

export interface Interview {
  id: string
  candidateName: string
  role: string
  type: InterviewType
  status: InterviewStatus
  scheduledAt: string
  duration?: number
  aiScores?: AIScores
  proctoringReport?: ProctoringReport
}

export interface AnalyticsMetric {
  label: string
  value: number | string
  change: number
  trend: 'up' | 'down'
}
