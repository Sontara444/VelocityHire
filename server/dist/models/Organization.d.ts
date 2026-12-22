import mongoose, { Document } from 'mongoose';
export interface IOrganization {
    name: string;
    domain: string;
    plan: 'starter' | 'growth' | 'enterprise';
    logo?: string;
    settings: {
        aiEnabled: boolean;
        assessmentsEnabled: boolean;
        videoInterviewEnabled: boolean;
        maxJobs: number;
        maxCandidatesPerMonth: number;
    };
    recruiterCount: number;
    jobCount: number;
    subscription: {
        status: 'active' | 'cancelled' | 'past_due' | 'trialing';
        currentPeriodEnd?: Date;
    };
    createdAt: Date;
    updatedAt: Date;
}
export interface OrganizationDocument extends IOrganization, Document {
}
export declare const Organization: mongoose.Model<OrganizationDocument, {}, {}, {}, mongoose.Document<unknown, {}, OrganizationDocument, {}, {}> & OrganizationDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Organization.d.ts.map