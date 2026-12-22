import mongoose, { Document } from 'mongoose';
export interface IProctoringEvent {
    time: number;
    event: string;
    severity: 'low' | 'medium' | 'high';
}
export interface IProctoringReport {
    riskScore: number;
    riskLevel: 'low' | 'medium' | 'high';
    faceDetectionRate: number;
    tabSwitches: number;
    events: IProctoringEvent[];
    identityVerified: boolean;
}
export interface IAIScores {
    communication: number;
    technical: number;
    behavioral: number;
    overall: number;
    confidence: number;
}
export interface IInterview {
    applicationId: mongoose.Types.ObjectId;
    candidateId: mongoose.Types.ObjectId;
    jobId: mongoose.Types.ObjectId;
    type: 'ai' | 'human' | 'panel';
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
    scheduledAt?: Date;
    startedAt?: Date;
    completedAt?: Date;
    duration?: number;
    recordingUrl?: string;
    transcriptUrl?: string;
    questions: Array<{
        id: string;
        text: string;
        answer?: string;
        score?: number;
    }>;
    aiScores?: IAIScores;
    proctoringReport?: IProctoringReport;
    proctoringStatus?: 'pending' | 'cleared' | 'flagged';
    proctoringNote?: string;
    feedback?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface InterviewDocument extends IInterview, Document {
}
export declare const Interview: mongoose.Model<InterviewDocument, {}, {}, {}, mongoose.Document<unknown, {}, InterviewDocument, {}, {}> & InterviewDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Interview.d.ts.map