export interface AppearancePrefs {
  density?: 'comfortable' | 'compact'
  dateFormat?: 'MMM DD YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
  timezone?: string
  language?: string
}

const PREFS_KEY = 'vh_appearance'

const TZ_MAP: Record<string, string> = {
  'UTC (GMT+0)': 'UTC',
  'US/Eastern (GMT-5)': 'America/New_York',
  'US/Pacific (GMT-8)': 'America/Los_Angeles',
  'Asia/Kolkata (GMT+5:30)': 'Asia/Kolkata',
  'Europe/London (GMT+0)': 'Europe/London',
}

export function resolveIanaTimezone(label?: string): string {
  return (label && TZ_MAP[label]) || 'UTC'
}

export function loadAppearancePrefs(): AppearancePrefs {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    return raw ? (JSON.parse(raw) as AppearancePrefs) : {}
  } catch {
    return {}
  }
}

export function applyAppearanceToDom(prefs: AppearancePrefs): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.density = prefs.density === 'compact' ? 'compact' : 'comfortable'
  document.documentElement.lang = prefs.language === 'English (UK)' ? 'en-GB' : 'en-US'
}

export function saveAppearancePrefs(prefs: AppearancePrefs): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  }
  applyAppearanceToDom(prefs)
}

export function formatPrefDate(
  dateInput: string | Date,
  overridePrefs?: AppearancePrefs,
  short = false
): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(date.getTime())) return ''

  const prefs = overridePrefs ?? loadAppearancePrefs()
  const timeZone = resolveIanaTimezone(prefs.timezone)
  const format = prefs.dateFormat ?? 'MMM DD YYYY'

  if (format === 'DD/MM/YYYY' || format === 'MM/DD/YYYY') {
    const locale = format === 'DD/MM/YYYY' ? 'en-GB' : 'en-US'
    return date.toLocaleDateString(locale, {
      timeZone,
      day: '2-digit',
      month: '2-digit',
      ...(short ? {} : { year: 'numeric' }),
    })
  }

  return date.toLocaleDateString('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    ...(short ? {} : { year: 'numeric' }),
  })
}

export function formatTodayBanner(overridePrefs?: AppearancePrefs): {
  greeting: string
  dateLabel: string
} {
  const now = new Date()
  const prefs = overridePrefs ?? loadAppearancePrefs()
  const timeZone = resolveIanaTimezone(prefs.timezone)
  const locale = prefs.language === 'English (UK)' ? 'en-GB' : 'en-US'

  const hourStr = now.toLocaleTimeString('en-US', { timeZone, hour: 'numeric', hour12: false })
  const hour = parseInt(hourStr, 10) || 12
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const dateLabel = now.toLocaleDateString(locale, {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  return { greeting, dateLabel }
}
