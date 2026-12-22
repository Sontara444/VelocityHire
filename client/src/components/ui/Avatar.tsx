/* eslint-disable @next/next/no-img-element */
import React from 'react'

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface AvatarProps {
  name?: string
  size?: Size
  src?: string
  online?: boolean
  className?: string
}

const sizes: Record<Size, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-11 h-11 text-base',
  xl: 'w-14 h-14 text-lg',
}

const colors = [
  '#0F766E',
  '#2563EB',
  '#7C3AED',
  '#D97706',
  '#DC2626',
  '#059669',
  '#0284C7',
]

function getInitials(name?: string): string {
  if (!name) return '?'
  const words = name.trim().split(/\s+/)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

function getColor(name?: string): string {
  if (!name) return colors[0]
  const i = name.charCodeAt(0) % colors.length
  return colors[i]
}

export default function Avatar({
  name,
  size = 'md',
  src,
  online,
  className = '',
}: AvatarProps) {
  const color = getColor(name)

  return (
    <div className={['relative inline-flex flex-shrink-0', className].join(' ')}>
      {src ? (
        <img
          src={src}
          alt={name ?? 'Avatar'}
          className={[
            sizes[size],
            'rounded-full object-cover ring-1 ring-[#E8E4DD]',
          ].join(' ')}
        />
      ) : (
        <div
          className={[
            sizes[size],
            'rounded-full flex items-center justify-center font-semibold text-white ring-1 ring-[#E8E4DD]',
          ].join(' ')}
          style={{ backgroundColor: color }}
        >
          {getInitials(name)}
        </div>
      )}
      {online && (
        <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#16A34A] ring-2 ring-white" />
      )}
    </div>
  )
}
