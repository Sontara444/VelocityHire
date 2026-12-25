import fs from 'fs'
import path from 'path'
import { Router, Request, Response, NextFunction } from 'express'
import multer from 'multer'
import { User } from '../models/User'
import { authMiddleware } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'
import { extractResumeText } from '../utils/resumeParser'

const router = Router()
const RESUME_DIR = path.resolve(process.cwd(), 'uploads', 'resumes')
const RECORDING_DIR = path.resolve(process.cwd(), 'uploads', 'recordings')

fs.mkdirSync(RESUME_DIR, { recursive: true })
fs.mkdirSync(RECORDING_DIR, { recursive: true })

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt'])
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'text/plain'])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (ALLOWED_EXTENSIONS.has(ext) || ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new CustomError('Only PDF or TXT resume files are allowed', 400))
    }
  },
})

function handleResumeMulter(req: Request, res: Response, next: NextFunction): void {
  upload.single('resume')(req, res, (err: unknown) => {
    if (!err) return next()
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new CustomError('Resume file must be 5 MB or smaller', 400))
    }
    next(err instanceof Error ? err : new CustomError('File upload failed', 400))
  })
}

// POST /api/uploads/resume
router.post(
  '/resume',
  authMiddleware,
  handleResumeMulter,
  asyncWrapper(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new CustomError('No resume file uploaded', 400)
    }

    const ext = path.extname(req.file.originalname).toLowerCase() || '.pdf'
    const baseName = path
      .basename(req.file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'resume'
    const storedFilename = `${req.user!.userId}-${Date.now()}-${baseName}${ext}`
    const fullPath = path.join(RESUME_DIR, storedFilename)

    await fs.promises.writeFile(fullPath, req.file.buffer)

    const resumeText = await extractResumeText(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    )

    const host = req.get('host') || `localhost:${process.env.PORT || 3001}`
    const resumeUrl = `${req.protocol}://${host}/uploads/resumes/${storedFilename}`

    const saveToProfile =
      req.query.saveToProfile === 'true' || req.body?.saveToProfile === 'true'

    if (saveToProfile) {
      await User.findByIdAndUpdate(req.user!.userId, {
        $set: {
          resumeUrl,
          resumeFilename: req.file.originalname,
          resumeText,
        },
      })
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
    })
  })
)

const ALLOWED_REC_EXTENSIONS = new Set(['.webm', '.mp4', '.ogg', '.m4a'])
const ALLOWED_REC_MIMES = new Set(['video/webm', 'video/mp4', 'audio/webm', 'audio/mp4', 'audio/ogg'])

const recordingUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, RECORDING_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.webm'
      const safeExt = ALLOWED_REC_EXTENSIONS.has(ext) ? ext : '.webm'
      const uid = (req as Request).user?.userId ?? 'anon'
      cb(null, `${uid}-${Date.now()}${safeExt}`)
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const baseMime = file.mimetype.split(';')[0].trim().toLowerCase()
    if (ALLOWED_REC_EXTENSIONS.has(ext) || ALLOWED_REC_MIMES.has(baseMime)) {
      cb(null, true)
    } else {
      cb(new CustomError('Only WebM, MP4, or OGG recordings are allowed', 400))
    }
  },
})

function handleRecordingMulter(req: Request, res: Response, next: NextFunction): void {
  recordingUpload.single('recording')(req, res, (err: unknown) => {
    if (!err) return next()
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new CustomError('Recording must be 50 MB or smaller', 400))
    }
    next(err instanceof Error ? err : new CustomError('Recording upload failed', 400))
  })
}

// POST /api/uploads/recording
router.post(
  '/recording',
  authMiddleware,
  handleRecordingMulter,
  asyncWrapper(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new CustomError('No recording file uploaded', 400)
    }

    const host = req.get('host') || `localhost:${process.env.PORT || 3001}`
    const recordingUrl = `${req.protocol}://${host}/uploads/recordings/${req.file.filename}`

    res.status(201).json({
      success: true,
      data: {
        recordingUrl,
        filename: req.file.filename,
        size: req.file.size,
      },
    })
  })
)

export default router
