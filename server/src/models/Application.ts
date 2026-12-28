import mongoose, { Document, Schema } from 'mongoose'

export type AssessmentAttemptStatus = 'not_started' | 'in_progress' | 'completed'

export interface IAssessmentInvite {
  tokenHash?: string
  sentAt?: Date
  expiresAt?: Date
  openedAt?: Date
  emailSent?: boolean
}

export interface IApplication {
  candidateId: mongoose.Types.ObjectId
  jobId: mongoose.Types.ObjectId
  assessmentId?: mongoose.Types.ObjectId
  organizationId: mongoose.Types.ObjectId
  stage:
    | 'applied'
    | 'screened'
    | 'assessment'
    | 'interview'
    | 'shortlisted'
    | 'hired'
    | 'rejected'
  assessmentStatus?: AssessmentAttemptStatus
  assessmentAssignedAt?: Date
  assessmentStartedAt?: Date
  assessmentCompletedAt?: Date
  assessmentInvite?: IAssessmentInvite
  scores: {
    resume?: number
    assessment?: number
    interview?: number
    overall?: number
  }
  resumeUrl?: string
  resumeText?: string
  resumeFilename?: string
  coverLetter?: string
  source?: string
  aiAnalysis?: {
    recommendation: string
    strengths: string[]
    weaknesses: string[]
    risks: string[]
    fitScore: number
  }
  notes: Array<{
    recruiterId: mongoose.Types.ObjectId
    content: string
    createdAt: Date
  }>
  stageHistory: Array<{
    stage: string
    changedAt: Date
    changedBy: mongoose.Types.ObjectId
  }>
  createdAt: Date
  updatedAt: Date
}

export interface ApplicationDocument extends IApplication, Document {}

const applicationSchema = new Schema<ApplicationDocument>(
  {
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
    assessmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Assessment',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    stage: {
      type: String,
      enum: [
        'applied',
        'screened',
        'assessment',
        'interview',
        'shortlisted',
        'hired',
        'rejected',
      ],
      default: 'applied',
    },
    assessmentStatus: {
      type: String,
      enum: ['not_started', 'in_progress', 'completed'],
    },
    assessmentAssignedAt: {
      type: Date,
    },
    assessmentStartedAt: {
      type: Date,
    },
    assessmentCompletedAt: {
      type: Date,
    },
    assessmentInvite: {
      tokenHash: { type: String, select: false },
      sentAt: { type: Date },
      expiresAt: { type: Date },
      openedAt: { type: Date },
      emailSent: { type: Boolean },
    },
    scores: {
      resume: { type: Number },
      assessment: { type: Number },
      interview: { type: Number },
      overall: { type: Number },
    },
    resumeUrl: {
      type: String,
    },
    resumeText: {
      type: String,
    },
    resumeFilename: {
      type: String,
    },
    coverLetter: {
      type: String,
    },
    source: {
      type: String,
      default: 'Direct Apply',
    },
    aiAnalysis: {
      recommendation: { type: String },
      strengths: [{ type: String }],
      weaknesses: [{ type: String }],
      risks: [{ type: String }],
      fitScore: { type: Number },
    },
    notes: [
      {
        recruiterId: {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        content: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    stageHistory: [
      {
        stage: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
        changedBy: {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
)

applicationSchema.index({ jobId: 1, stage: 1 })
applicationSchema.index({ candidateId: 1, jobId: 1 }, { unique: true })
applicationSchema.index({ 'assessmentInvite.tokenHash': 1 }, { sparse: true })

export const Application = mongoose.model<ApplicationDocument>(
  'Application',
  applicationSchema
)
