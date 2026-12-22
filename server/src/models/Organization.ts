import mongoose, { Document, Schema } from 'mongoose'

export interface IOrganization {
  name: string
  domain: string
  plan: 'starter' | 'growth' | 'enterprise'
  logo?: string
  settings: {
    aiEnabled: boolean
    assessmentsEnabled: boolean
    videoInterviewEnabled: boolean
    maxJobs: number
    maxCandidatesPerMonth: number
  }
  recruiterCount: number
  jobCount: number
  subscription: {
    status: 'active' | 'cancelled' | 'past_due' | 'trialing'
    currentPeriodEnd?: Date
  }
  createdAt: Date
  updatedAt: Date
}

export interface OrganizationDocument extends IOrganization, Document {}

const organizationSchema = new Schema<OrganizationDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    domain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    plan: {
      type: String,
      enum: ['starter', 'growth', 'enterprise'],
      default: 'starter',
    },
    logo: {
      type: String,
    },
    settings: {
      aiEnabled: { type: Boolean, default: true },
      assessmentsEnabled: { type: Boolean, default: true },
      videoInterviewEnabled: { type: Boolean, default: false },
      maxJobs: { type: Number, default: 10 },
      maxCandidatesPerMonth: { type: Number, default: 100 },
    },
    recruiterCount: {
      type: Number,
      default: 0,
    },
    jobCount: {
      type: Number,
      default: 0,
    },
    subscription: {
      status: {
        type: String,
        enum: ['active', 'cancelled', 'past_due', 'trialing'],
        default: 'trialing',
      },
      currentPeriodEnd: {
        type: Date,
      },
    },
  },
  {
    timestamps: true,
  }
)

export const Organization = mongoose.model<OrganizationDocument>(
  'Organization',
  organizationSchema
)
