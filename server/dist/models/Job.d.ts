import mongoose, { Document } from 'mongoose';
export interface IJob {
    title: string;
    description: string;
    requirements: string[];
    department: string;
    location: string;
    type: 'full-time' | 'part-time' | 'remote' | 'contract';
    salary: {
        min: number;
        max: number;
        currency: string;
    };
    status: 'draft' | 'active' | 'closed' | 'paused';
    organizationId: mongoose.Types.ObjectId;
    recruiterId: mongoose.Types.ObjectId;
    applicantCount: number;
    screenedCount: number;
    shortlistedCount: number;
    skills: string[];
    aiConfig: {
        minScore: number;
        autoScreen: boolean;
        autoAssessment: boolean;
    };
    closedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}
export interface JobDocument extends IJob, Document {
}
export declare const Job: mongoose.Model<JobDocument, {}, {}, {}, mongoose.Document<unknown, {}, JobDocument, {}, {}> & JobDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Job.d.ts.map