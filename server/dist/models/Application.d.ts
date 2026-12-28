import mongoose, { Document } from 'mongoose';
export type AssessmentAttemptStatus = 'not_started' | 'in_progress' | 'completed';
export interface IAssessmentInvite {
    tokenHash?: string;
    sentAt?: Date;
    expiresAt?: Date;
    openedAt?: Date;
    emailSent?: boolean;
}
export interface IApplication {
    candidateId: mongoose.Types.ObjectId;
    jobId: mongoose.Types.ObjectId;
    assessmentId?: mongoose.Types.ObjectId;
    organizationId: mongoose.Types.ObjectId;
    stage: 'applied' | 'screened' | 'assessment' | 'interview' | 'shortlisted' | 'hired' | 'rejected';
    assessmentStatus?: AssessmentAttemptStatus;
    assessmentAssignedAt?: Date;
    assessmentStartedAt?: Date;
    assessmentCompletedAt?: Date;
    assessmentInvite?: IAssessmentInvite;
    scores: {
        resume?: number;
        assessment?: number;
        interview?: number;
        overall?: number;
    };
    resumeUrl?: string;
    resumeText?: string;
    resumeFilename?: string;
    coverLetter?: string;
    source?: string;
    aiAnalysis?: {
        recommendation: string;
        strengths: string[];
        weaknesses: string[];
        risks: string[];
        fitScore: number;
    };
    notes: Array<{
        recruiterId: mongoose.Types.ObjectId;
        content: string;
        createdAt: Date;
    }>;
    stageHistory: Array<{
        stage: string;
        changedAt: Date;
        changedBy: mongoose.Types.ObjectId;
    }>;
    createdAt: Date;
    updatedAt: Date;
}
export interface ApplicationDocument extends IApplication, Document {
}
export declare const Application: mongoose.Model<ApplicationDocument, {}, {}, {}, mongoose.Document<unknown, {}, ApplicationDocument, {}, {}> & ApplicationDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Application.d.ts.map