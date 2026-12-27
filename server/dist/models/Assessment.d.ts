import mongoose, { Document } from 'mongoose';
export interface IQuestion {
    id: string;
    text: string;
    options: string[];
    correct: number | string;
    starterCode?: string;
    expectedKeywords?: string[];
    explanation?: string;
    difficulty: 'easy' | 'medium' | 'hard';
    points: number;
    tags: string[];
}
export interface IAssessment {
    title: string;
    description: string;
    type: 'coding' | 'mcq' | 'aptitude' | 'behavioral';
    jobId?: mongoose.Types.ObjectId;
    organizationId: mongoose.Types.ObjectId;
    timeLimit: number;
    passingScore: number;
    dueDate?: Date;
    aiGenerated: boolean;
    questions: IQuestion[];
    totalPoints: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
export interface AssessmentDocument extends IAssessment, Document {
}
export declare const Assessment: mongoose.Model<AssessmentDocument, {}, {}, {}, mongoose.Document<unknown, {}, AssessmentDocument, {}, {}> & AssessmentDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Assessment.d.ts.map