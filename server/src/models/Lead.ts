import mongoose, { Document, Schema } from 'mongoose'

export interface ILead {
  type: 'demo' | 'newsletter'
  email: string
  name?: string
  company?: string
  createdAt: Date
  updatedAt: Date
}

export interface LeadDocument extends ILead, Document {}

const leadSchema = new Schema<LeadDocument>(
  {
    type: {
      type: String,
      enum: ['demo', 'newsletter'],
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      trim: true,
    },
    company: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
)

leadSchema.index({ type: 1, email: 1 })

export const Lead = mongoose.model<LeadDocument>('Lead', leadSchema)
