import Link from 'next/link'
import { ArrowLeft, Zap } from 'lucide-react'

export default function TermsPage() {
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
          <h1 className="text-2xl font-bold text-[#1C1C1C] tracking-tight">Terms of Service</h1>
          <p className="text-sm text-[#6B6B6B] leading-relaxed">
            By using VelocityHire, recruiters and candidates agree to provide accurate account, job, and application information and to use assessment and interview tools ethically.
          </p>
          <p className="text-sm text-[#6B6B6B] leading-relaxed">
            AI screening, ranking, and evaluation metrics are assistive tools; final hiring decisions remain the responsibility of the recruiting organization.
          </p>
        </div>
      </div>
    </div>
  )
}
