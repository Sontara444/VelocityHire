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
Object.defineProperty(exports, "__esModule", { value: true });
exports.Application = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const applicationSchema = new mongoose_1.Schema({
    candidateId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    jobId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Job',
        required: true,
    },
    assessmentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Assessment',
    },
    organizationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true,
    },
    stage: {
        type: String,
        enum: [
            'applied',
            'screened',
            'assessment',
            'interview',
            'shortlisted',
            'hired',
            'rejected',
        ],
        default: 'applied',
    },
    assessmentStatus: {
        type: String,
        enum: ['not_started', 'in_progress', 'completed'],
    },
    assessmentAssignedAt: {
        type: Date,
    },
    assessmentStartedAt: {
        type: Date,
    },
    assessmentCompletedAt: {
        type: Date,
    },
    assessmentInvite: {
        tokenHash: { type: String, select: false },
        sentAt: { type: Date },
        expiresAt: { type: Date },
        openedAt: { type: Date },
        emailSent: { type: Boolean },
    },
    scores: {
        resume: { type: Number },
        assessment: { type: Number },
        interview: { type: Number },
        overall: { type: Number },
    },
    resumeUrl: {
        type: String,
    },
    resumeText: {
        type: String,
    },
    resumeFilename: {
        type: String,
    },
    coverLetter: {
        type: String,
    },
    source: {
        type: String,
        default: 'Direct Apply',
    },
    aiAnalysis: {
        recommendation: { type: String },
        strengths: [{ type: String }],
        weaknesses: [{ type: String }],
        risks: [{ type: String }],
        fitScore: { type: Number },
    },
    notes: [
        {
            recruiterId: {
                type: mongoose_1.Schema.Types.ObjectId,
                ref: 'User',
                required: true,
            },
            content: { type: String, required: true },
            createdAt: { type: Date, default: Date.now },
        },
    ],
    stageHistory: [
        {
            stage: { type: String, required: true },
            changedAt: { type: Date, default: Date.now },
            changedBy: {
                type: mongoose_1.Schema.Types.ObjectId,
                ref: 'User',
                required: true,
            },
        },
    ],
}, {
    timestamps: true,
});
applicationSchema.index({ jobId: 1, stage: 1 });
applicationSchema.index({ candidateId: 1, jobId: 1 }, { unique: true });
applicationSchema.index({ 'assessmentInvite.tokenHash': 1 }, { sparse: true });
exports.Application = mongoose_1.default.model('Application', applicationSchema);
//# sourceMappingURL=Application.js.map