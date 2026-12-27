import mongoose, { Document, Schema } from 'mongoose'

export interface IQuestion {
  id: string
  text: string
  options: string[]
  correct: number | string
  starterCode?: string
  expectedKeywords?: string[]
  explanation?: string
  difficulty: 'easy' | 'medium' | 'hard'
  points: number
  tags: string[]
}

export interface IAssessment {
  title: string
  description: string
  type: 'coding' | 'mcq' | 'aptitude' | 'behavioral'
  jobId?: mongoose.Types.ObjectId
  organizationId: mongoose.Types.ObjectId
  timeLimit: number
  passingScore: number
  dueDate?: Date
  aiGenerated: boolean
  questions: IQuestion[]
  totalPoints: number
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface AssessmentDocument extends IAssessment, Document {}

const questionSchema = new Schema<IQuestion>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    options: [{ type: String }],
    correct: { type: Schema.Types.Mixed, required: true },
    starterCode: { type: String },
    expectedKeywords: [{ type: String }],
    explanation: { type: String },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    points: { type: Number, default: 1 },
    tags: [{ type: String }],
  },
  { _id: false }
)

const assessmentSchema = new Schema<AssessmentDocument>(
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
    type: {
      type: String,
      enum: ['coding', 'mcq', 'aptitude', 'behavioral'],
      required: true,
    },
    jobId: {
      type: Schema.Types.ObjectId,
      ref: 'Job',
      required: false,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    timeLimit: {
      type: Number,
      required: true,
      min: 1,
    },
    passingScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    dueDate: {
      type: Date,
    },
    aiGenerated: {
      type: Boolean,
      default: false,
    },
    questions: [questionSchema],
    totalPoints: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
)

assessmentSchema.pre('save', function (next) {
  this.totalPoints = this.questions.reduce((sum, q) => sum + q.points, 0)
  next()
})

export const Assessment = mongoose.model<AssessmentDocument>(
  'Assessment',
  assessmentSchema
)
