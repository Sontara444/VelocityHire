import mongoose, { Document, Schema } from 'mongoose'

export interface IProctoringEvent {
  time: number
  event: string
  severity: 'low' | 'medium' | 'high'
}

export interface IProctoringReport {
  riskScore: number
  riskLevel: 'low' | 'medium' | 'high'
  faceDetectionRate: number
  tabSwitches: number
  events: IProctoringEvent[]
  identityVerified: boolean
}

export interface IAIScores {
  communication: number
  technical: number
  behavioral: number
  overall: number
  confidence: number
}

export interface IInterview {
  applicationId: mongoose.Types.ObjectId
  candidateId: mongoose.Types.ObjectId
  jobId: mongoose.Types.ObjectId
  type: 'ai' | 'human' | 'panel'
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  scheduledAt?: Date
  startedAt?: Date
  completedAt?: Date
  duration?: number
  recordingUrl?: string
  transcriptUrl?: string
  questions: Array<{
    id: string
    text: string
    answer?: string
    score?: number
  }>
  aiScores?: IAIScores
  proctoringReport?: IProctoringReport
  proctoringStatus?: 'pending' | 'cleared' | 'flagged'
  proctoringNote?: string
  feedback?: string
  createdAt: Date
  updatedAt: Date
}

export interface InterviewDocument extends IInterview, Document {}

const proctoringEventSchema = new Schema<IProctoringEvent>(
  {
    time: { type: Number, required: true },
    event: { type: String, required: true },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'low',
    },
  },
  { _id: false }
)

const interviewSchema = new Schema<InterviewDocument>(
  {
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    candidateId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    jobId: {
      type: Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
    },
    type: {
      type: String,
      enum: ['ai', 'human', 'panel'],
      required: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'in_progress', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    scheduledAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    duration: { type: Number },
    recordingUrl: { type: String },
    transcriptUrl: { type: String },
    questions: [
      {
        id: { type: String, required: true },
        text: { type: String, required: true },
        answer: { type: String },
        score: { type: Number },
        _id: false,
      },
    ],
    aiScores: {
      communication: { type: Number },
      technical: { type: Number },
      behavioral: { type: Number },
      overall: { type: Number },
      confidence: { type: Number },
    },
    proctoringReport: {
      riskScore: { type: Number },
      riskLevel: {
        type: String,
        enum: ['low', 'medium', 'high'],
      },
      faceDetectionRate: { type: Number },
      tabSwitches: { type: Number },
      events: [proctoringEventSchema],
      identityVerified: { type: Boolean },
    },
    proctoringStatus: {
      type: String,
      enum: ['pending', 'cleared', 'flagged'],
      default: 'pending',
    },
    proctoringNote: { type: String },
    feedback: { type: String },
  },
  {
    timestamps: true,
  }
)

interviewSchema.index({ applicationId: 1 })
interviewSchema.index({ candidateId: 1 })

export const Interview = mongoose.model<InterviewDocument>(
  'Interview',
  interviewSchema
)
