import React from 'react'

type Variant = 'default' | 'success' | 'warning' | 'danger' | 'teal' | 'blue' | 'purple' | 'slate'

interface BadgeProps {
  variant?: Variant
  children: React.ReactNode
  dot?: boolean
  className?: string
}

const variants: Record<Variant, string> = {
  default: 'bg-[#F5F3EF] text-[#6B6B6B] border-[#E8E4DD]',
  success: 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]',
  warning: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
  danger: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
  teal: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]',
  blue: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
  purple: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
  slate: 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]',
}

const dots: Record<Variant, string> = {
  default: 'bg-[#9CA3AF]',
  success: 'bg-[#16A34A]',
  warning: 'bg-[#D97706]',
  danger: 'bg-[#DC2626]',
  teal: 'bg-[#0F766E]',
  blue: 'bg-[#2563EB]',
  purple: 'bg-[#7C3AED]',
  slate: 'bg-[#64748B]',
}

export default function Badge({
  variant = 'default',
  children,
  dot,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border',
        variants[variant],
        className,
      ].join(' ')}
    >
      {dot && (
        <span
          className={[
            'w-1.5 h-1.5 rounded-full flex-shrink-0',
            dots[variant],
          ].join(' ')}
        />
      )}
      {children}
    </span>
  )
}
