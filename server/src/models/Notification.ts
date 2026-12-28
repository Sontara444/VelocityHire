import mongoose, { Document, Schema } from 'mongoose'

export type NotificationType = 'application' | 'assessment' | 'interview' | 'stage' | 'security'

export interface INotification {
  userId: mongoose.Types.ObjectId
  type: NotificationType
  title: string
  message: string
  link?: string
  read: boolean
  emailSent: boolean
  emailTo?: string
  eventKey?: string
  createdAt: Date
  updatedAt: Date
}

export interface NotificationDocument extends INotification, Document {}

const notificationSchema = new Schema<NotificationDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['application', 'assessment', 'interview', 'stage', 'security'],
      default: 'application',
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    link: { type: String, trim: true },
    read: { type: Boolean, default: false },
    emailSent: { type: Boolean, default: false },
    emailTo: { type: String, trim: true },
    eventKey: { type: String, trim: true },
  },
  { timestamps: true }
)

notificationSchema.index({ userId: 1, createdAt: -1 })
notificationSchema.index({ userId: 1, eventKey: 1 }, { sparse: true })

export const Notification = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema
)
