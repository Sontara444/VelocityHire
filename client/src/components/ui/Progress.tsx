'use client'
import React from 'react'

interface ProgressProps {
  value: number
  className?: string
  label?: string
  showValue?: boolean
  color?: string
  size?: 'sm' | 'md' | 'lg'
}

export default function Progress({
  value,
  className = '',
  label,
  showValue,
  color = '#0F766E',
  size = 'md',
}: ProgressProps) {
  const h = size === 'sm' ? 'h-1' : size === 'lg' ? 'h-3' : 'h-1.5'
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="flex justify-between items-center mb-1.5">
          {label && <span className="text-xs text-[#6B6B6B]">{label}</span>}
          {showValue && (
            <span className="text-xs font-medium text-[#1C1C1C]">{clamped}%</span>
          )}
        </div>
      )}
      <div className={['bg-[#F5F3EF] rounded-full overflow-hidden', h].join(' ')}>
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  )
}
