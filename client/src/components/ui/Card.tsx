import React from 'react'

interface CardProps {
  children: React.ReactNode
  className?: string
  hover?: boolean
  padding?: boolean
  onClick?: () => void
}

export default function Card({
  children,
  className = '',
  hover,
  padding = true,
  onClick,
}: CardProps) {
  return (
    <div
      onClick={onClick}
      className={[
        'bg-white rounded-xl border border-[#E8E4DD] shadow-[0_1px_3px_0_rgba(0,0,0,0.06)]',
        padding ? 'p-6' : '',
        hover
          ? 'hover:shadow-[0_4px_12px_0_rgba(0,0,0,0.08)] hover:-translate-y-0.5 transition-all duration-200'
          : '',
        onClick ? 'cursor-pointer' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}
