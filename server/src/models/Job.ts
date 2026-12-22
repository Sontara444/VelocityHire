import mongoose, { Document, Schema } from 'mongoose'

export interface IJob {
  title: string
  description: string
  requirements: string[]
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'remote' | 'contract'
  salary: {
    min: number
    max: number
    currency: string
  }
  status: 'draft' | 'active' | 'closed' | 'paused'
  organizationId: mongoose.Types.ObjectId
  recruiterId: mongoose.Types.ObjectId
  applicantCount: number
  screenedCount: number
  shortlistedCount: number
  skills: string[]
  aiConfig: {
    minScore: number
    autoScreen: boolean
    autoAssessment: boolean
  }
  closedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface JobDocument extends IJob, Document {}

const jobSchema = new Schema<JobDocument>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    requirements: [
      {
        type: String,
      },
    ],
    department: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['full-time', 'part-time', 'remote', 'contract'],
      default: 'full-time',
    },
    salary: {
      min: { type: Number, default: 0 },
      max: { type: Number, default: 0 },
      currency: { type: String, default: 'USD' },
    },
    status: {
      type: String,
      enum: ['draft', 'active', 'closed', 'paused'],
      default: 'draft',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    recruiterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    applicantCount: {
      type: Number,
      default: 0,
    },
    screenedCount: {
      type: Number,
      default: 0,
    },
    shortlistedCount: {
      type: Number,
      default: 0,
    },
    skills: [
      {
        type: String,
      },
    ],
    aiConfig: {
      minScore: { type: Number, default: 60 },
      autoScreen: { type: Boolean, default: false },
      autoAssessment: { type: Boolean, default: false },
    },
    closedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
)

jobSchema.index({ organizationId: 1, status: 1 })

export const Job = mongoose.model<JobDocument>('Job', jobSchema)
