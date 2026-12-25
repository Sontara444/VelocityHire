import Link from 'next/link'
import { ArrowLeft, Zap } from 'lucide-react'

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] px-6 py-12">
      <div className="max-w-2xl mx-auto">
        <Link href="/" className="inline-flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-[#0F766E] rounded-xl flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <span className="text-base font-semibold text-[#1C1C1C] tracking-tight">VelocityHire</span>
        </Link>

        <div className="bg-white border border-[#E8E4DD] rounded-2xl p-8 shadow-sm space-y-4">
          <Link href="/signup" className="inline-flex items-center gap-1.5 text-xs text-[#6B6B6B] hover:text-[#1C1C1C]">
            <ArrowLeft size={13} />Back to Sign up
          </Link>
          <h1 className="text-2xl font-bold text-[#1C1C1C] tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-[#6B6B6B] leading-relaxed">
            VelocityHire collects account details (name, email, role), uploaded resumes, assessment answers, and interview responses solely to power the recruitment workflow between candidates and hiring teams.
          </p>
          <p className="text-sm text-[#6B6B6B] leading-relaxed">
            Passwords are encrypted before storage, Google Sign-In verifies your email via OAuth 2.0, and you may deactivate your account at any time from Settings.
          </p>
        </div>
      </div>
    </div>
  )
}
