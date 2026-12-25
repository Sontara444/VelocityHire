"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const User_1 = require("../models/User");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const resumeParser_1 = require("../utils/resumeParser");
const router = (0, express_1.Router)();
const RESUME_DIR = path_1.default.resolve(process.cwd(), 'uploads', 'resumes');
const RECORDING_DIR = path_1.default.resolve(process.cwd(), 'uploads', 'recordings');
fs_1.default.mkdirSync(RESUME_DIR, { recursive: true });
fs_1.default.mkdirSync(RECORDING_DIR, { recursive: true });
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt']);
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'text/plain']);
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        if (ALLOWED_EXTENSIONS.has(ext) || ALLOWED_MIME_TYPES.has(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new errorHandler_1.CustomError('Only PDF or TXT resume files are allowed', 400));
        }
    },
});
function handleResumeMulter(req, res, next) {
    upload.single('resume')(req, res, (err) => {
        if (!err)
            return next();
        if (err instanceof multer_1.default.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return next(new errorHandler_1.CustomError('Resume file must be 5 MB or smaller', 400));
        }
        next(err instanceof Error ? err : new errorHandler_1.CustomError('File upload failed', 400));
    });
}
// POST /api/uploads/resume
router.post('/resume', auth_1.authMiddleware, handleResumeMulter, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    if (!req.file) {
        throw new errorHandler_1.CustomError('No resume file uploaded', 400);
    }
    const ext = path_1.default.extname(req.file.originalname).toLowerCase() || '.pdf';
    const baseName = path_1.default
        .basename(req.file.originalname, ext)
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'resume';
    const storedFilename = `${req.user.userId}-${Date.now()}-${baseName}${ext}`;
    const fullPath = path_1.default.join(RESUME_DIR, storedFilename);
    await fs_1.default.promises.writeFile(fullPath, req.file.buffer);
    const resumeText = await (0, resumeParser_1.extractResumeText)(req.file.buffer, req.file.mimetype, req.file.originalname);
    const host = req.get('host') || `localhost:${process.env.PORT || 3001}`;
    const resumeUrl = `${req.protocol}://${host}/uploads/resumes/${storedFilename}`;
    const saveToProfile = req.query.saveToProfile === 'true' || req.body?.saveToProfile === 'true';
    if (saveToProfile) {
        await User_1.User.findByIdAndUpdate(req.user.userId, {
            $set: {
                resumeUrl,
                resumeFilename: req.file.originalname,
                resumeText,
            },
        });
    }
    res.status(201).json({
        success: true,
        data: {
            resumeUrl,
            filename: storedFilename,
            originalName: req.file.originalname,
            size: req.file.size,
            resumeText,
            charCount: resumeText.length,
        },
    });
}));
const ALLOWED_REC_EXTENSIONS = new Set(['.webm', '.mp4', '.ogg', '.m4a']);
const ALLOWED_REC_MIMES = new Set(['video/webm', 'video/mp4', 'audio/webm', 'audio/mp4', 'audio/ogg']);
const recordingUpload = (0, multer_1.default)({
    storage: multer_1.default.diskStorage({
        destination: (_req, _file, cb) => cb(null, RECORDING_DIR),
        filename: (req, file, cb) => {
            const ext = path_1.default.extname(file.originalname).toLowerCase() || '.webm';
            const safeExt = ALLOWED_REC_EXTENSIONS.has(ext) ? ext : '.webm';
            const uid = req.user?.userId ?? 'anon';
            cb(null, `${uid}-${Date.now()}${safeExt}`);
        },
    }),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        const baseMime = file.mimetype.split(';')[0].trim().toLowerCase();
        if (ALLOWED_REC_EXTENSIONS.has(ext) || ALLOWED_REC_MIMES.has(baseMime)) {
            cb(null, true);
        }
        else {
            cb(new errorHandler_1.CustomError('Only WebM, MP4, or OGG recordings are allowed', 400));
        }
    },
});
function handleRecordingMulter(req, res, next) {
    recordingUpload.single('recording')(req, res, (err) => {
        if (!err)
            return next();
        if (err instanceof multer_1.default.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return next(new errorHandler_1.CustomError('Recording must be 50 MB or smaller', 400));
        }
        next(err instanceof Error ? err : new errorHandler_1.CustomError('Recording upload failed', 400));
    });
}
// POST /api/uploads/recording
router.post('/recording', auth_1.authMiddleware, handleRecordingMulter, (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    if (!req.file) {
        throw new errorHandler_1.CustomError('No recording file uploaded', 400);
    }
    const host = req.get('host') || `localhost:${process.env.PORT || 3001}`;
    const recordingUrl = `${req.protocol}://${host}/uploads/recordings/${req.file.filename}`;
    res.status(201).json({
        success: true,
        data: {
            recordingUrl,
            filename: req.file.filename,
            size: req.file.size,
        },
    });
}));
exports.default = router;
//# sourceMappingURL=uploads.js.map