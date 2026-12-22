# VelocityHire Design System

## Design Philosophy
VelocityHire's design language is built on the principle of "calm authority" — a premium recruitment operating system that communicates trust and competence through restraint, not spectacle. Inspired by Linear, Stripe Dashboard, Notion, Ramp, Mercury, and Ashby.

**Keywords:** Calm · Elegant · Trustworthy · Organized · Efficient · Human-first

## Brand Identity
- **Product:** VelocityHire — Recruitment Operating System
- **Tagline:** "Hire Top Talent in Hours, Not Weeks"
- **Personality:** Professional, Intelligent, Trustworthy, Data-driven
- **Voice:** Confident, precise, human-centered

## Color System

| Role | Value | Usage |
|------|-------|-------|
| Page Background | #FAF8F5 | Warm off-white — all page backgrounds |
| Card Background | #FFFFFF | All card and panel surfaces |
| Secondary Surface | #F5F3EF | Sidebar, hover states, subtle fills |
| Border | #E8E4DD | All borders, dividers |
| Border Strong | #D1CBC0 | Emphasis borders, focused elements |
| Primary Text | #1C1C1C | Headings, body text |
| Secondary Text | #6B6B6B | Labels, captions, metadata |
| Muted Text | #9CA3AF | Placeholders, disabled states |
| Accent (Teal) | #0F766E | Primary CTA, active states, links |
| Accent Hover | #115E59 | Teal hover state |
| Accent Light | #F0FDFA | Teal backgrounds, subtle highlights |
| Success | #16A34A | Positive states, confirmations |
| Warning | #D97706 | Caution indicators |
| Danger | #DC2626 | Errors, destructive actions |

### What to Avoid
- Dark backgrounds (#0F172A, #111827) — except inside embedded code editors or video call interfaces
- Bright gradients (purple→blue, neon)
- Glassmorphism (backdrop-blur + bg-white/5)
- Glowing effects, shadows >12px spread
- Neon or saturated accent colors

## Typography

**Font Family:** Inter (Google Fonts)
Import: https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap

| Style | Size | Weight | Color | Notes |
|-------|------|--------|-------|-------|
| Page Title | 24px | 600 | #1C1C1C | tracking-tight |
| Section H2 | 20px | 600 | #1C1C1C | |
| Card Title | 16px | 600 | #1C1C1C | |
| Body | 14px | 400 | #1C1C1C | leading-relaxed |
| Small | 13px | 400 | #6B6B6B | |
| Caption | 12px | 500 | #6B6B6B | |
| Section Label | 11px | 600 | #6B6B6B | uppercase tracking-widest |
| Metric Number | 24-28px | 600 | #1C1C1C | tabular-nums |

**Anti-patterns:** 72px hero text, decorative font families, italic body text, all-caps headings.

## Component Specifications

### Cards
Base: bg-white rounded-xl border border-[#E8E4DD] shadow-[0_1px_3px_0_rgba(0,0,0,0.06)]
Padding: p-5 (dashboard), p-6 (full cards), p-4 (compact)
Hover: hover:shadow-[0_4px_12px_0_rgba(0,0,0,0.08)] hover:-translate-y-0.5

### Buttons

| Variant | Class | Use case |
|---------|-------|----------|
| Primary | bg-[#0F766E] text-white hover:bg-[#115E59] rounded-lg px-4 py-2 | Primary actions |
| Secondary | bg-white border border-[#E8E4DD] text-[#1C1C1C] hover:bg-[#F5F3EF] rounded-lg | Secondary actions |
| Ghost | text-[#6B6B6B] hover:bg-[#F5F3EF] hover:text-[#1C1C1C] rounded-lg | Tertiary |
| Danger | bg-[#DC2626] text-white hover:bg-red-700 rounded-lg | Destructive |
| Outline Teal | border border-[#0F766E] text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg | Secondary CTA |

### Inputs
bg-white border border-[#E8E4DD] rounded-lg px-3 py-2 text-sm text-[#1C1C1C]
Focus: focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]
Placeholder: text-[#9CA3AF]

### Badges

| Variant | Background | Text | Border |
|---------|-----------|------|--------|
| Default | #F5F3EF | #6B6B6B | #E8E4DD |
| Success | #F0FDF4 | #16A34A | #BBF7D0 |
| Warning | #FFFBEB | #D97706 | #FDE68A |
| Danger | #FEF2F2 | #DC2626 | #FECACA |
| Teal | #F0FDFA | #0F766E | #99F6E4 |
| Blue | #EFF6FF | #2563EB | #BFDBFE |

All badges: px-2 py-0.5 rounded-full text-xs font-medium border

### Tabs
Underline style. Container: border-b border-[#E8E4DD]
Active: border-b-2 border-[#0F766E] text-[#0F766E] font-medium
Inactive: text-[#6B6B6B] hover:text-[#1C1C1C] hover:border-[#D1CBC0]

## Layout System

### Dashboard Layout
- Sidebar: 220px, bg-white, border-r border-[#E8E4DD]
- Header: 56px, bg-white, border-b border-[#E8E4DD]
- Content: bg-[#FAF8F5], p-8
- Active nav item: bg-[#F0FDFA] text-[#0F766E] font-medium rounded-lg

### Content Max-widths
- Landing page: max-w-7xl
- Candidate portal: max-w-6xl
- Settings/Forms: max-w-2xl

### Spacing Scale
xs=4px, sm=8px, md=16px, lg=24px, xl=32px, 2xl=48px, 3xl=64px

### Border Radius
sm=6px (rounded-md), DEFAULT=8px (rounded-lg), lg=12px (rounded-xl), xl=16px (rounded-2xl)

## Charts (Recharts)

Background: transparent (on white cards)
Grid: CartesianGrid stroke="#F5F3EF" strokeDasharray="0" (NO dashed lines)
Axis: tick={{ fill:'#6B6B6B', fontSize:11 }}
Tooltip: bg-white border border-[#E8E4DD] rounded-lg shadow-sm p-3 text-xs

### Color Palette for Charts
- Primary: #0F766E (teal)
- Secondary: #6B7280 (slate)
- Tertiary: #16A34A (green)
- Quaternary: #D97706 (amber)
- Fill opacity: 0.08-0.12 for area fills

Avoid bright/saturated chart colors. Use muted, professional tones.

## Icons
Library: Lucide React only
Default size: 16px (inline), 20px (buttons), 24px (section icons)
Stroke width: 1.5 (Lucide default)
Color: inherit from parent or #6B6B6B for neutral icons

Never use emojis as UI elements.

## Animation Guidelines
Library: Framer Motion (subtle only)

| Type | Duration | Use |
|------|----------|-----|
| Fade + slide up | 0.5s | Section reveals (whileInView) |
| Hover elevation | 0.15s | Card hover (-translate-y-0.5) |
| Accordion | 0.2s | FAQ expand/collapse |
| Page transition | 0.3s | Route changes |
| Micro-interaction | 0.1s | Button clicks, toggles |

Avoid: spring animations with high stiffness, 3D transforms, scale>1.05, opacity flickers.
Always: respect prefers-reduced-motion

## Responsive Breakpoints
sm: 640px, md: 768px, lg: 1024px, xl: 1280px, 2xl: 1536px

Mobile-first approach. Dashboard sidebar collapses to overlay on mobile.

## Pricing Tiers
| Plan | Price | Candidates/mo | Key Features |
|------|-------|---------------|--------------|
| Starter | $99/mo | 500 | Resume screening, Basic assessments |
| Growth | $299/mo | 2,000 | All features, Priority support |
| Enterprise | Custom | Unlimited | Custom AI, Dedicated CSM, SLA |

## Quality Checklist
- [ ] No dark backgrounds except embedded terminals/video players
- [ ] All text meets 4.5:1 contrast on white
- [ ] All clickable elements have cursor-pointer
- [ ] Hover states are visible but subtle
- [ ] Focus rings visible (ring-2 ring-[#0F766E]/40)
- [ ] No emojis as icons
- [ ] Font is Inter (not Plus Jakarta Sans, not system default)
- [ ] Cards use border + shadow-sm (not glassmorphism)
- [ ] Accent teal (#0F766E) used consistently for interactive elements
