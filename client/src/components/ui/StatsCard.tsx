import React from 'react'
import { TrendingUp, TrendingDown } from 'lucide-react'

interface StatsCardProps {
  title: string
  value: string | number
  change?: number
  trend?: 'up' | 'down'
  icon?: React.ReactNode
  suffix?: string
  className?: string
}

export default function StatsCard({
  title,
  value,
  change,
  trend,
  icon,
  suffix,
  className = '',
}: StatsCardProps) {
  return (
    <div
      className={[
        'bg-white rounded-xl border border-[#E8E4DD] shadow-[0_1px_3px_0_rgba(0,0,0,0.06)] p-5',
        className,
      ].join(' ')}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-[#6B6B6B] uppercase tracking-wide">
            {title}
          </p>
          <p className="text-2xl font-semibold text-[#1C1C1C] mt-1.5 tabular-nums">
            {value}
            {suffix && (
              <span className="text-sm font-normal text-[#6B6B6B] ml-1">{suffix}</span>
            )}
          </p>
        </div>
        {icon && (
          <div className="w-8 h-8 rounded-lg bg-[#F5F3EF] flex items-center justify-center text-[#6B6B6B] flex-shrink-0">
            {icon}
          </div>
        )}
      </div>
      {change !== undefined && (
        <div
          className={[
            'flex items-center gap-1 mt-3 text-xs font-medium',
            trend === 'up' ? 'text-[#16A34A]' : 'text-[#DC2626]',
          ].join(' ')}
        >
          {trend === 'up' ? (
            <TrendingUp size={12} strokeWidth={1.5} />
          ) : (
            <TrendingDown size={12} strokeWidth={1.5} />
          )}
          {trend === 'up' ? '+' : ''}{change}% vs last month
        </div>
      )}
    </div>
  )
}
