import mongoose, { Document } from 'mongoose';
export type NotificationType = 'application' | 'assessment' | 'interview' | 'stage' | 'security';
export interface INotification {
    userId: mongoose.Types.ObjectId;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    read: boolean;
    emailSent: boolean;
    emailTo?: string;
    eventKey?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface NotificationDocument extends INotification, Document {
}
export declare const Notification: mongoose.Model<NotificationDocument, {}, {}, {}, mongoose.Document<unknown, {}, NotificationDocument, {}, {}> & NotificationDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Notification.d.ts.map