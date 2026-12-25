import mongoose, { Document } from 'mongoose';
export interface ILead {
    type: 'demo' | 'newsletter';
    email: string;
    name?: string;
    company?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface LeadDocument extends ILead, Document {
}
export declare const Lead: mongoose.Model<LeadDocument, {}, {}, {}, mongoose.Document<unknown, {}, LeadDocument, {}, {}> & LeadDocument & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=Lead.d.ts.map