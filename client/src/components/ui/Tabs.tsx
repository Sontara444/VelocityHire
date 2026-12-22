'use client'
import React from 'react'

interface Tab {
  id: string
  label: string
  icon?: React.ReactNode
}

interface TabsProps {
  tabs: Tab[]
  activeTab: string
  onChange: (id: string) => void
  className?: string
}

export default function Tabs({
  tabs,
  activeTab,
  onChange,
  className = '',
}: TabsProps) {
  return (
    <div
      className={[
        'flex items-center gap-0.5 border-b border-[#E8E4DD]',
        className,
      ].join(' ')}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={[
            'flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-all duration-150 cursor-pointer',
            activeTab === tab.id
              ? 'border-[#0F766E] text-[#0F766E]'
              : 'border-transparent text-[#6B6B6B] hover:text-[#1C1C1C] hover:border-[#D1CBC0]',
          ].join(' ')}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  )
}
