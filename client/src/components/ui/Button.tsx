'use client'
import React from 'react'
import { Loader2 } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'xs' | 'sm' | 'md' | 'lg'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: React.ReactNode
  children?: React.ReactNode
}

const variants: Record<Variant, string> = {
  primary: 'bg-[#0F766E] text-white hover:bg-[#115E59] border border-[#0F766E] hover:border-[#115E59]',
  secondary: 'bg-white text-[#1C1C1C] hover:bg-[#F5F3EF] border border-[#E8E4DD]',
  ghost: 'bg-transparent text-[#6B6B6B] hover:bg-[#F5F3EF] hover:text-[#1C1C1C] border border-transparent',
  danger: 'bg-[#DC2626] text-white hover:bg-red-700 border border-[#DC2626]',
  outline: 'bg-transparent text-[#0F766E] hover:bg-[#F0FDFA] border border-[#0F766E]',
}

const sizes: Record<Size, string> = {
  xs: 'px-2.5 py-1 text-xs rounded-md gap-1',
  sm: 'px-3 py-1.5 text-sm rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-lg gap-2',
  lg: 'px-5 py-2.5 text-base rounded-lg gap-2',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  children,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={[
        'inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className,
      ].join(' ')}
    >
      {loading ? <Loader2 className="animate-spin" size={14} strokeWidth={1.5} /> : icon}
      {children}
    </button>
  )
}
