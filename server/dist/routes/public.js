"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const Lead_1 = require("../models/Lead");
const errorHandler_1 = require("../middleware/errorHandler");
const router = (0, express_1.Router)();
const newsletterSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email('Please enter a valid email address'),
});
const demoSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2, 'Please enter your name'),
    email: zod_1.z.string().trim().email('Please enter a valid work email'),
    company: zod_1.z.string().trim().max(120).optional(),
});
// POST /api/public/newsletter
router.post('/newsletter', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = newsletterSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    const email = parsed.data.email.toLowerCase();
    await Lead_1.Lead.findOneAndUpdate({ type: 'newsletter', email }, { $set: { type: 'newsletter', email } }, { upsert: true, new: true });
    res.status(201).json({
        success: true,
        message: 'Subscribed! Thanks for joining VelocityHire updates.',
    });
}));
// POST /api/public/demo
router.post('/demo', (0, errorHandler_1.asyncWrapper)(async (req, res) => {
    const parsed = demoSchema.safeParse(req.body);
    if (!parsed.success) {
        throw new errorHandler_1.CustomError(parsed.error.errors[0].message, 400);
    }
    await Lead_1.Lead.create({
        type: 'demo',
        email: parsed.data.email.toLowerCase(),
        name: parsed.data.name,
        company: parsed.data.company,
    });
    res.status(201).json({
        success: true,
        message: 'Demo request received! Our team will contact you shortly.',
    });
}));
exports.default = router;
//# sourceMappingURL=public.js.map