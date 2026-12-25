"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPasswordResetEmail = sendPasswordResetEmail;
exports.sendTeamInviteEmail = sendTeamInviteEmail;
exports.notifyUser = notifyUser;
const Notification_1 = require("../models/Notification");
const User_1 = require("../models/User");
function hasResendKey() {
    const key = process.env.RESEND_API_KEY;
    return Boolean(key && !key.startsWith('your-') && key.trim().length > 10);
}
async function sendViaResend(to, subject, html) {
    if (!hasResendKey())
        return false;
    try {
        const from = process.env.EMAIL_FROM || 'VelocityHire <onboarding@resend.dev>';
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ from, to: [to], subject, html }),
        });
        return res.ok;
    }
    catch {
        return false;
    }
}
async function sendPasswordResetEmail(to, name, resetUrl) {
    const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;">
      <h2 style="color:#0F766E;margin:0 0 12px;">Reset your VelocityHire password</h2>
      <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">Hi ${name},</p>
      <p style="color:#6B6B6B;font-size:14px;line-height:1.6;">We received a request to reset your password. Click below within 30 minutes to choose a new password:</p>
      <p style="margin:24px 0;"><a href="${resetUrl}" style="background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a></p>
      <p style="color:#9CA3AF;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;
    return sendViaResend(to, 'Reset your VelocityHire password', html);
}
async function sendTeamInviteEmail(to, name, orgName, inviteUrl) {
    const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;">
      <h2 style="color:#0F766E;margin:0 0 12px;">You&apos;re invited to ${orgName} on VelocityHire</h2>
      <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">Hi ${name},</p>
      <p style="color:#6B6B6B;font-size:14px;line-height:1.6;">You&apos;ve been invited to join <strong>${orgName}</strong> as a hiring team member. Set your password below to get started:</p>
      <p style="margin:24px 0;"><a href="${inviteUrl}" style="background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Accept Invitation</a></p>
    </div>
  `;
    return sendViaResend(to, `Invitation to join ${orgName} on VelocityHire`, html);
}
async function notifyUser(params) {
    const { userId, type, title, message, link, emailTo, sendEmail = true } = params;
    let allowEmail = sendEmail;
    let allowInApp = true;
    try {
        const recipient = await User_1.User.findById(userId).select('preferences').lean();
        const prefs = recipient?.preferences;
        if (prefs?.notifications) {
            if (type === 'application' && prefs.notifications.newApplication === false)
                allowEmail = false;
            if (type === 'assessment' && prefs.notifications.assessmentComplete === false)
                allowEmail = false;
            if (type === 'interview' && prefs.notifications.interviewScheduled === false)
                allowEmail = false;
        }
        if (prefs?.inAppNotifications) {
            if (type === 'stage' && prefs.inAppNotifications.stageChange === false)
                allowInApp = false;
        }
    }
    catch {
        // Non-fatal fallback: keep default delivery flags
    }
    let emailSent = false;
    if (allowEmail && emailTo) {
        const html = `
      <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;">
        <h2 style="color:#0F766E;margin:0 0 8px;">${title}</h2>
        <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">${message}</p>
        ${link ? `<p style="margin-top:20px;"><a href="${process.env.CLIENT_URL || 'http://localhost:3000'}${link}" style="background:#0F766E;color:#fff;padding:9px 16px;border-radius:8px;text-decoration:none;font-size:13px;">Open in VelocityHire</a></p>` : ''}
      </div>
    `;
        emailSent = await sendViaResend(emailTo, title, html);
    }
    if (!allowInApp)
        return;
    try {
        await Notification_1.Notification.create({
            userId,
            type,
            title,
            message,
            link,
            emailSent,
            emailTo,
        });
    }
    catch {
        // Non-fatal: notification logging should never fail primary API requests
    }
}
//# sourceMappingURL=emailService.js.map