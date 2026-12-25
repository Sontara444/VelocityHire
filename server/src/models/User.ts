import mongoose, { Document, Model, Schema } from 'mongoose'
import bcrypt from 'bcryptjs'

export interface IUserPreferences {
  notifications?: {
    newApplication?: boolean
    assessmentComplete?: boolean
    interviewScheduled?: boolean
    candidateMessage?: boolean
    weeklyDigest?: boolean
    productUpdates?: boolean
  }
  inAppNotifications?: {
    stageChange?: boolean
    scoreAvailable?: boolean
    systemAnnouncements?: boolean
  }
  appearance?: {
    density?: 'comfortable' | 'compact'
    dateFormat?: 'MMM DD YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
    timezone?: string
    language?: string
  }
}

export interface IUser {
  email: string
  password: string
  name: string
  role: 'recruiter' | 'candidate' | 'admin'
  organizationId?: mongoose.Types.ObjectId
  googleId?: string
  authProvider?: 'local' | 'google'
  avatar?: string
  headline?: string
  skills?: string[]
  resumeUrl?: string
  resumeText?: string
  resumeFilename?: string
  bio?: string
  resetPasswordToken?: string
  resetPasswordExpires?: Date
  preferences?: IUserPreferences
  lastLogin?: Date
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface UserDocument extends IUser, Document {
  comparePassword(candidatePassword: string): Promise<boolean>
}

export interface UserModel extends Model<UserDocument> {}

const userSchema = new Schema<UserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['recruiter', 'candidate', 'admin'],
      default: 'candidate',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
    },
    googleId: {
      type: String,
      trim: true,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    avatar: {
      type: String,
    },
    headline: {
      type: String,
      trim: true,
    },
    skills: [
      {
        type: String,
        trim: true,
      },
    ],
    resumeUrl: {
      type: String,
      trim: true,
    },
    resumeText: {
      type: String,
    },
    resumeFilename: {
      type: String,
      trim: true,
    },
    bio: {
      type: String,
      trim: true,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
    },
    preferences: {
      notifications: {
        newApplication: { type: Boolean, default: true },
        assessmentComplete: { type: Boolean, default: true },
        interviewScheduled: { type: Boolean, default: true },
        candidateMessage: { type: Boolean, default: false },
        weeklyDigest: { type: Boolean, default: true },
        productUpdates: { type: Boolean, default: false },
      },
      inAppNotifications: {
        stageChange: { type: Boolean, default: true },
        scoreAvailable: { type: Boolean, default: true },
        systemAnnouncements: { type: Boolean, default: false },
      },
      appearance: {
        density: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' },
        dateFormat: {
          type: String,
          enum: ['MMM DD YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY'],
          default: 'MMM DD YYYY',
        },
        timezone: { type: String, default: 'UTC (GMT+0)' },
        language: { type: String, default: 'English (US)' },
      },
    },
    lastLogin: {
      type: Date,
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

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next()
  try {
    const salt = await bcrypt.genSalt(12)
    this.password = await bcrypt.hash(this.password, salt)
    next()
  } catch (err) {
    next(err as Error)
  }
})

userSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password)
}

userSchema.set('toJSON', {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transform: (_doc: unknown, ret: any) => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    delete ret.password
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    delete ret.resetPasswordToken
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    delete ret.resetPasswordExpires
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return ret
  },
})

export const User = mongoose.model<UserDocument, UserModel>('User', userSchema)
