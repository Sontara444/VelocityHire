"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const Notification_1 = require("../models/Notification");
const auth_1 = require("../middleware/auth");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
// GET /api/notifications — list user notifications + unread count
router.get('/', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const [items, unreadCount] = await Promise.all([
        Notification_1.Notification.find({ userId: req.user.userId })
            .sort({ createdAt: -1 })
            .limit(20),
        Notification_1.Notification.countDocuments({ userId: req.user.userId, read: false }),
    ]);
    res.json({ success: true, data: items, unreadCount });
}));
// PATCH /api/notifications/read-all
router.patch('/read-all', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    await Notification_1.Notification.updateMany({ userId: req.user.userId, read: false }, { $set: { read: true } });
    res.json({ success: true, message: 'All notifications marked as read' });
}));
// PATCH /api/notifications/:id/read
router.patch('/:id/read', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const item = await Notification_1.Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user.userId }, { $set: { read: true } }, { new: true });
    if (!item) {
        throw new errorHandler_1.CustomError('Notification not found', 404);
    }
    res.json({ success: true, data: item });
}));
exports.default = router;
//# sourceMappingURL=notifications.js.map