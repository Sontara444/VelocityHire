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
exports.Interview = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const proctoringEventSchema = new mongoose_1.Schema({
    time: { type: Number, required: true },
    event: { type: String, required: true },
    severity: {
        type: String,
        enum: ['low', 'medium', 'high'],
        default: 'low',
    },
}, { _id: false });
const interviewSchema = new mongoose_1.Schema({
    applicationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Application',
        required: true,
    },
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
    type: {
        type: String,
        enum: ['ai', 'human', 'panel'],
        required: true,
    },
    status: {
        type: String,
        enum: ['scheduled', 'in_progress', 'completed', 'cancelled'],
        default: 'scheduled',
    },
    scheduledAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    duration: { type: Number },
    recordingUrl: { type: String },
    transcriptUrl: { type: String },
    questions: [
        {
            id: { type: String, required: true },
            text: { type: String, required: true },
            answer: { type: String },
            score: { type: Number },
            _id: false,
        },
    ],
    aiScores: {
        communication: { type: Number },
        technical: { type: Number },
        behavioral: { type: Number },
        overall: { type: Number },
        confidence: { type: Number },
    },
    proctoringReport: {
        riskScore: { type: Number },
        riskLevel: {
            type: String,
            enum: ['low', 'medium', 'high'],
        },
        faceDetectionRate: { type: Number },
        tabSwitches: { type: Number },
        events: [proctoringEventSchema],
        identityVerified: { type: Boolean },
    },
    proctoringStatus: {
        type: String,
        enum: ['pending', 'cleared', 'flagged'],
        default: 'pending',
    },
    proctoringNote: { type: String },
    feedback: { type: String },
}, {
    timestamps: true,
});
interviewSchema.index({ applicationId: 1 });
interviewSchema.index({ candidateId: 1 });
exports.Interview = mongoose_1.default.model('Interview', interviewSchema);
//# sourceMappingURL=Interview.js.map