"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.User = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const userSchema = new mongoose_1.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
    },
    password: {
        type: String,
        required: true,
        minlength: 8,
    },
    name: {
        type: String,
        required: true,
        trim: true,
    },
    role: {
        type: String,
        enum: ['recruiter', 'candidate', 'admin'],
        default: 'candidate',
    },
    organizationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Organization',
    },
    googleId: {
        type: String,
        trim: true,
    },
    authProvider: {
        type: String,
        enum: ['local', 'google'],
        default: 'local',
    },
    avatar: {
        type: String,
    },
    headline: {
        type: String,
        trim: true,
    },
    skills: [
        {
            type: String,
            trim: true,
        },
    ],
    resumeUrl: {
        type: String,
        trim: true,
    },
    resumeText: {
        type: String,
    },
    resumeFilename: {
        type: String,
        trim: true,
    },
    bio: {
        type: String,
        trim: true,
    },
    resetPasswordToken: {
        type: String,
        select: false,
    },
    resetPasswordExpires: {
        type: Date,
        select: false,
    },
    preferences: {
        notifications: {
            newApplication: { type: Boolean, default: true },
            assessmentComplete: { type: Boolean, default: true },
            interviewScheduled: { type: Boolean, default: true },
            candidateMessage: { type: Boolean, default: false },
            weeklyDigest: { type: Boolean, default: true },
            productUpdates: { type: Boolean, default: false },
        },
        inAppNotifications: {
            stageChange: { type: Boolean, default: true },
            scoreAvailable: { type: Boolean, default: true },
            systemAnnouncements: { type: Boolean, default: false },
        },
        appearance: {
            density: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' },
            dateFormat: {
                type: String,
                enum: ['MMM DD YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY'],
                default: 'MMM DD YYYY',
            },
            timezone: { type: String, default: 'UTC (GMT+0)' },
            language: { type: String, default: 'English (US)' },
        },
    },
    lastLogin: {
        type: Date,
    },
    isActive: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
});
userSchema.pre('save', async function (next) {
    if (!this.isModified('password'))
        return next();
    try {
        const salt = await bcryptjs_1.default.genSalt(12);
        this.password = await bcryptjs_1.default.hash(this.password, salt);
        next();
    }
    catch (err) {
        next(err);
    }
});
userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcryptjs_1.default.compare(candidatePassword, this.password);
};
userSchema.set('toJSON', {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    transform: (_doc, ret) => {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        delete ret.password;
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        delete ret.resetPasswordToken;
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        delete ret.resetPasswordExpires;
        // eslint-disable-next-line @typescript-eslint/no-unsafe-return
        return ret;
    },
});
exports.User = mongoose_1.default.model('User', userSchema);
//# sourceMappingURL=User.js.map