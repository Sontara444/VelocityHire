import mongoose from 'mongoose'
import { Notification, NotificationType } from '../models/Notification'
import { User } from '../models/User'

function hasResendKey(): boolean {
  const key = process.env.RESEND_API_KEY
  return Boolean(key && !key.startsWith('your-') && key.trim().length > 10)
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

async function sendViaResend(to: string, subject: string, html: string): Promise<boolean> {
  if (!hasResendKey()) return false
  try {
    const from = process.env.EMAIL_FROM || 'VelocityHire <onboarding@resend.dev>'
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    })
    if (!res.ok) {
      console.warn(`Email delivery via Resend failed (${res.status})`)
    }
    return res.ok
  } catch (err) {
    console.warn('Email delivery via Resend error:', err instanceof Error ? err.message : err)
    return false
  }
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  resetUrl: string
): Promise<boolean> {
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;">
      <h2 style="color:#0F766E;margin:0 0 12px;">Reset your VelocityHire password</h2>
      <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">Hi ${escapeHtml(name)},</p>
      <p style="color:#6B6B6B;font-size:14px;line-height:1.6;">We received a request to reset your password. Click below within 30 minutes to choose a new password:</p>
      <p style="margin:24px 0;"><a href="${resetUrl}" style="background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a></p>
      <p style="color:#9CA3AF;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `
  return sendViaResend(to, 'Reset your VelocityHire password', html)
}

export async function sendTeamInviteEmail(
  to: string,
  name: string,
  orgName: string,
  inviteUrl: string
): Promise<boolean> {
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;">
      <h2 style="color:#0F766E;margin:0 0 12px;">You&apos;re invited to ${escapeHtml(orgName)} on VelocityHire</h2>
      <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">Hi ${escapeHtml(name)},</p>
      <p style="color:#6B6B6B;font-size:14px;line-height:1.6;">You&apos;ve been invited to join <strong>${escapeHtml(orgName)}</strong> as a hiring team member. Set your password below to get started:</p>
      <p style="margin:24px 0;"><a href="${inviteUrl}" style="background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Accept Invitation</a></p>
    </div>
  `
  return sendViaResend(to, `Invitation to join ${orgName} on VelocityHire`, html)
}

export async function sendAssessmentInviteEmail(params: {
  to: string
  candidateName: string
  assessmentTitle: string
  assessmentType: string
  timeLimit: number
  passingScore: number
  questionCount: number
  jobTitle?: string
  companyName?: string
  dueDate?: Date
  assessmentUrl: string
}): Promise<boolean> {
  const {
    to,
    candidateName,
    assessmentTitle,
    assessmentType,
    timeLimit,
    passingScore,
    questionCount,
    jobTitle,
    companyName,
    dueDate,
    assessmentUrl,
  } = params

  const dueStr = dueDate
    ? new Date(dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:auto;padding:28px;border:1px solid #E8E4DD;border-radius:14px;background:#ffffff;">
      <div style="margin-bottom:18px;">
        <span style="display:inline-block;background:#F0FDFA;color:#0F766E;border:1px solid #99F6E4;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:600;">VelocityHire Assessment</span>
      </div>
      <h2 style="color:#1C1C1C;margin:0 0 10px;font-size:20px;">You&apos;re invited to take an assessment</h2>
      <p style="color:#1C1C1C;font-size:14px;line-height:1.6;margin:0 0 12px;">Hi ${escapeHtml(candidateName || 'Candidate')},</p>
      <p style="color:#6B6B6B;font-size:14px;line-height:1.6;margin:0 0 18px;">
        ${companyName ? `<strong>${escapeHtml(companyName)}</strong> has` : 'The hiring team has'} invited you to complete <strong>${escapeHtml(assessmentTitle)}</strong>${jobTitle ? ` for the <strong>${escapeHtml(jobTitle)}</strong> role` : ''}.
      </p>
      <div style="background:#FAF8F5;border:1px solid #E8E4DD;border-radius:10px;padding:14px 16px;margin:0 0 22px;font-size:13px;color:#1C1C1C;">
        <div style="margin-bottom:6px;"><span style="color:#6B6B6B;">Assessment:</span> <strong>${escapeHtml(assessmentTitle)}</strong></div>
        <div style="margin-bottom:6px;"><span style="color:#6B6B6B;">Format:</span> ${escapeHtml(assessmentType.toUpperCase())} &middot; ${questionCount} questions</div>
        <div style="margin-bottom:${dueStr ? '6px' : '0'};"><span style="color:#6B6B6B;">Time Limit:</span> ${timeLimit} minutes &middot; Passing Score: ${passingScore}%</div>
        ${dueStr ? `<div><span style="color:#6B6B6B;">Due Date:</span> ${escapeHtml(dueStr)}</div>` : ''}
      </div>
      <p style="margin:0 0 22px;">
        <a href="${assessmentUrl}" style="display:inline-block;background:#0F766E;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">Start Assessment</a>
      </p>
      <p style="color:#9CA3AF;font-size:12px;line-height:1.5;margin:0;">
        If the button above doesn&apos;t work, copy and open this link in your browser:<br />
        <a href="${assessmentUrl}" style="color:#0F766E;word-break:break-all;">${escapeHtml(assessmentUrl)}</a>
      </p>
    </div>
  `
  return sendViaResend(
    to,
    `Assessment Invitation: ${assessmentTitle}${jobTitle ? ` — ${jobTitle}` : ''}`,
    html
  )
}

export async function notifyUser(params: {
  userId: string | mongoose.Types.ObjectId
  type: NotificationType
  title: string
  message: string
  link?: string
  emailTo?: string
  sendEmail?: boolean
  logEmailSent?: boolean
  respectPreferences?: boolean
  ctaLabel?: string
  eventKey?: string
  isScoreAlert?: boolean
}): Promise<void> {
  const {
    userId,
    type,
    title,
    message,
    link,
    emailTo,
    sendEmail = true,
    logEmailSent,
    respectPreferences = true,
    ctaLabel = 'Open in VelocityHire',
    eventKey,
  } = params

  if (eventKey && typeof Notification.exists === 'function') {
    try {
      const alreadySent = await Notification.exists({ userId, eventKey })
      if (alreadySent) return
    } catch {
      // Non-fatal fallback
    }
  }

  let allowEmail = sendEmail
  let allowInApp = true
  try {
    const recipient = await User.findById(userId).select('preferences').lean()
    const prefs = recipient?.preferences
    if (respectPreferences && prefs?.notifications) {
      if (type === 'application' && prefs.notifications.newApplication === false) allowEmail = false
      if (type === 'assessment' && prefs.notifications.assessmentComplete === false) allowEmail = false
      if (type === 'interview' && prefs.notifications.interviewScheduled === false) allowEmail = false
    }
    if (prefs?.inAppNotifications) {
      if (type === 'stage' && prefs.inAppNotifications.stageChange === false) allowInApp = false
      if (params.isScoreAlert && prefs.inAppNotifications.scoreAvailable === false) allowInApp = false
    }
  } catch {
    // Non-fatal fallback: keep default delivery flags
  }

  let emailSent = false
  if (allowEmail && emailTo) {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000'
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E8E4DD;border-radius:12px;background:#ffffff;">
        <h2 style="color:#0F766E;margin:0 0 8px;">${escapeHtml(title)}</h2>
        <p style="color:#1C1C1C;font-size:14px;line-height:1.6;">${escapeHtml(message)}</p>
        ${link ? `<p style="margin-top:20px;"><a href="${clientUrl}${link}" style="display:inline-block;background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;">${escapeHtml(ctaLabel)}</a></p>` : ''}
      </div>
    `
    emailSent = await sendViaResend(emailTo, title, html)
  }

  if (!allowInApp) return

  try {
    await Notification.create({
      userId,
      type,
      title,
      message,
      link,
      emailSent: logEmailSent ?? emailSent,
      emailTo,
      ...(eventKey ? { eventKey } : {}),
    })
  } catch {
    // Non-fatal: notification logging should never fail primary API requests
  }
}
