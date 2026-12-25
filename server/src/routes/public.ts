import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { Lead } from '../models/Lead'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'

const router = Router()

const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
})

const demoSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name'),
  email: z.string().trim().email('Please enter a valid work email'),
  company: z.string().trim().max(120).optional(),
})

// POST /api/public/newsletter
router.post(
  '/newsletter',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = newsletterSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    const email = parsed.data.email.toLowerCase()
    await Lead.findOneAndUpdate(
      { type: 'newsletter', email },
      { $set: { type: 'newsletter', email } },
      { upsert: true, new: true }
    )

    res.status(201).json({
      success: true,
      message: 'Subscribed! Thanks for joining VelocityHire updates.',
    })
  })
)

// POST /api/public/demo
router.post(
  '/demo',
  asyncWrapper(async (req: Request, res: Response) => {
    const parsed = demoSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new CustomError(parsed.error.errors[0].message, 400)
    }

    await Lead.create({
      type: 'demo',
      email: parsed.data.email.toLowerCase(),
      name: parsed.data.name,
      company: parsed.data.company,
    })

    res.status(201).json({
      success: true,
      message: 'Demo request received! Our team will contact you shortly.',
    })
  })
)

export default router
