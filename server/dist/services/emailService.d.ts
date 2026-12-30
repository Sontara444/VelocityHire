import mongoose from 'mongoose';
import { NotificationType } from '../models/Notification';
export declare function sendPasswordResetEmail(to: string, name: string, resetUrl: string): Promise<boolean>;
export declare function sendTeamInviteEmail(to: string, name: string, orgName: string, inviteUrl: string): Promise<boolean>;
export declare function sendAssessmentInviteEmail(params: {
    to: string;
    candidateName: string;
    assessmentTitle: string;
    assessmentType: string;
    timeLimit: number;
    passingScore: number;
    questionCount: number;
    jobTitle?: string;
    companyName?: string;
    dueDate?: Date;
    assessmentUrl: string;
}): Promise<boolean>;
export declare function notifyUser(params: {
    userId: string | mongoose.Types.ObjectId;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    emailTo?: string;
    sendEmail?: boolean;
    logEmailSent?: boolean;
    respectPreferences?: boolean;
    ctaLabel?: string;
    eventKey?: string;
    isScoreAlert?: boolean;
}): Promise<void>;
//# sourceMappingURL=emailService.d.ts.map