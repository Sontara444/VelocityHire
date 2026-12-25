import mongoose, { Document, Model } from 'mongoose';
export interface IUserPreferences {
    notifications?: {
        newApplication?: boolean;
        assessmentComplete?: boolean;
        interviewScheduled?: boolean;
        candidateMessage?: boolean;
        weeklyDigest?: boolean;
        productUpdates?: boolean;
    };
    inAppNotifications?: {
        stageChange?: boolean;
        scoreAvailable?: boolean;
        systemAnnouncements?: boolean;
    };
    appearance?: {
        density?: 'comfortable' | 'compact';
        dateFormat?: 'MMM DD YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY';
        timezone?: string;
        language?: string;
    };
}
export interface IUser {
    email: string;
    password: string;
    name: string;
    role: 'recruiter' | 'candidate' | 'admin';
    organizationId?: mongoose.Types.ObjectId;
    googleId?: string;
    authProvider?: 'local' | 'google';
    avatar?: string;
    headline?: string;
    skills?: string[];
    resumeUrl?: string;
    resumeText?: string;
    resumeFilename?: string;
    bio?: string;
    resetPasswordToken?: string;
    resetPasswordExpires?: Date;
    preferences?: IUserPreferences;
    lastLogin?: Date;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
export interface UserDocument extends IUser, Document {
    comparePassword(candidatePassword: string): Promise<boolean>;
}
export interface UserModel extends Model<UserDocument> {
}
export declare const User: UserModel;
//# sourceMappingURL=User.d.ts.map