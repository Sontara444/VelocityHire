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
exports.Assessment = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const questionSchema = new mongoose_1.Schema({
    id: { type: String, required: true },
    text: { type: String, required: true },
    options: [{ type: String }],
    correct: { type: mongoose_1.Schema.Types.Mixed, required: true },
    starterCode: { type: String },
    expectedKeywords: [{ type: String }],
    explanation: { type: String },
    difficulty: {
        type: String,
        enum: ['easy', 'medium', 'hard'],
        default: 'medium',
    },
    points: { type: Number, default: 1 },
    tags: [{ type: String }],
}, { _id: false });
const assessmentSchema = new mongoose_1.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        required: true,
    },
    type: {
        type: String,
        enum: ['coding', 'mcq', 'aptitude', 'behavioral'],
        required: true,
    },
    jobId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Job',
        required: false,
    },
    organizationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true,
    },
    timeLimit: {
        type: Number,
        required: true,
        min: 1,
    },
    passingScore: {
        type: Number,
        required: true,
        min: 0,
        max: 100,
    },
    dueDate: {
        type: Date,
    },
    aiGenerated: {
        type: Boolean,
        default: false,
    },
    questions: [questionSchema],
    totalPoints: {
        type: Number,
        default: 0,
    },
    isActive: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
});
assessmentSchema.pre('save', function (next) {
    this.totalPoints = this.questions.reduce((sum, q) => sum + q.points, 0);
    next();
});
exports.Assessment = mongoose_1.default.model('Assessment', assessmentSchema);
//# sourceMappingURL=Assessment.js.map