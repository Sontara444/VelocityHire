import { Router, Request, Response } from 'express'
import { Notification } from '../models/Notification'
import { authMiddleware } from '../middleware/auth'
import { asyncWrapper, CustomError } from '../middleware/errorHandler'

const router = Router()
router.use(authMiddleware)

// GET /api/notifications — list user notifications + unread count
router.get(
  '/',
  asyncWrapper(async (req: Request, res: Response) => {
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user!.userId })
        .sort({ createdAt: -1 })
        .limit(20),
      Notification.countDocuments({ userId: req.user!.userId, read: false }),
    ])

    res.json({ success: true, data: items, unreadCount })
  })
)

// PATCH /api/notifications/read-all
router.patch(
  '/read-all',
  asyncWrapper(async (req: Request, res: Response) => {
    await Notification.updateMany(
      { userId: req.user!.userId, read: false },
      { $set: { read: true } }
    )
    res.json({ success: true, message: 'All notifications marked as read' })
  })
)

// PATCH /api/notifications/:id/read
router.patch(
  '/:id/read',
  asyncWrapper(async (req: Request, res: Response) => {
    const item = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { read: true } },
      { new: true }
    )
    if (!item) {
      throw new CustomError('Notification not found', 404)
    }
    res.json({ success: true, data: item })
  })
)

export default router
