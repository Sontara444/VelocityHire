'use client'

import { useState, useEffect } from 'react'
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import {
  Download, Clock, DollarSign, Award, TrendingUp,
  ArrowUpRight, ArrowDownRight, FileText, BarChart2, TrendingDown,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Overview {
  totalApplicants: number; hired: number; screened: number
  shortlisted: number; rejected: number; activeJobs: number
  avgTimeToHire: number; costPerHire: number; conversionRate: number
}

interface FunnelItem { stage: string; count: number; rate: number }

interface TrendItem { month: string; applications: number; hired: number; screened: number }

interface SourceItem { source: string; percentage: number; count: number }

interface JobMetricItem {
  job: { id: string; title: string; department: string; status: string }
  applicants: number
  screened: number
  shortlisted: number
  hired: number
  conversionRate: number
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1) }

function fmtMonthKey(key: string): string {
  const [y, m] = key.split('-')
  return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString('en-US', { month: 'short' })
}

const PIE_COLORS = ['#0F766E', '#6B7280', '#D97706', '#16A34A', '#2563EB']
const DATE_RANGES = ['Last 30d', 'Last 90d', 'Last 6m', 'Last Year']
const MONTHS_MAP: Record<string, number> = { 'Last 30d': 1, 'Last 90d': 3, 'Last 6m': 6, 'Last Year': 12 }

function Skeleton({ className }: { className?: string }) {
  return <div className={`bg-[#F0EDE8] animate-pulse rounded ${className ?? ''}`} />
}

const CustomTooltip = ({ active, payload, label }: {
  active?: boolean; payload?: { color: string; name: string; value: number }[]; label?: string
}) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-[#E8E4DD] rounded-lg shadow-sm p-3 text-xs text-[#1C1C1C]">
      {label && <p className="font-medium text-[#1C1C1C] mb-1.5">{label}</p>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-[#6B6B6B] capitalize">{p.name}:</span>
          <span className="font-medium text-[#1C1C1C]">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

const REPORTS = [
  { title: 'Monthly Summary', desc: 'Complete monthly hiring report', icon: FileText },
  { title: 'Q2 Report', desc: 'Quarterly analytics overview', icon: BarChart2 },
  { title: 'YTD Analytics', desc: 'Year-to-date performance overview', icon: Award },
]

export default function AnalyticsPage() {
  const [dateRange, setDateRange] = useState('Last 6m')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [funnel, setFunnel] = useState<FunnelItem[]>([])
  const [trends, setTrends] = useState<TrendItem[]>([])
  const [sources, setSources] = useState<SourceItem[]>([])
  const [jobMetrics, setJobMetrics] = useState<JobMetricItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const months = MONTHS_MAP[dateRange] ?? 6
    setLoading(true)
    Promise.allSettled([
      apiFetch<{ success: boolean; data: Overview }>('/api/analytics/overview'),
      apiFetch<{ success: boolean; data: FunnelItem[] }>('/api/analytics/funnel'),
      apiFetch<{ success: boolean; data: TrendItem[] }>(`/api/analytics/trends?months=${months}`),
      apiFetch<{ success: boolean; data: SourceItem[] }>('/api/analytics/sources'),
      apiFetch<{ success: boolean; data: JobMetricItem[] }>('/api/analytics/jobs'),
    ]).then(([ov, fn, tr, sr, jb]) => {
      if (ov.status === 'fulfilled') setOverview(ov.value.data)
      if (fn.status === 'fulfilled') setFunnel(fn.value.data.filter(f => f.stage !== 'rejected'))
      if (tr.status === 'fulfilled') setTrends(tr.value.data)
      if (sr.status === 'fulfilled') setSources(sr.value.data)
      if (jb.status === 'fulfilled') setJobMetrics(jb.value.data)
      setLoading(false)
    })
  }, [dateRange])

  const handleExportCsv = () => {
    const rows: string[] = [
      'Section,Label,Value',
      `Overview,Total Applicants,${overview?.totalApplicants ?? 0}`,
      `Overview,Screened,${overview?.screened ?? 0}`,
      `Overview,Shortlisted,${overview?.shortlisted ?? 0}`,
      `Overview,Hired,${overview?.hired ?? 0}`,
      `Overview,Avg Time to Hire (days),${overview?.avgTimeToHire ?? 0}`,
      `Overview,Conversion Rate (%),${overview?.conversionRate ?? 0}`,
      ...funnel.map(f => `Funnel,${f.stage},${f.count} (${f.rate}%)`),
      ...trends.map(t => `Trend (${t.month}),Applications/Screened/Hired,${t.applications}/${t.screened}/${t.hired}`),
      ...jobMetrics.map(j => `Job,"${j.job.title}",Applicants=${j.applicants} Hired=${j.hired} Conv=${j.conversionRate}%`),
    ]
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `velocityhire-analytics-${dateRange.toLowerCase().replace(/\s+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintReport = (title: string) => {
    const win = window.open('', '_blank', 'width=850,height=700')
    if (!win) return
    const funnelRows = funnel.map(f => `<tr><td>${capitalize(f.stage)}</td><td>${f.count}</td><td>${f.rate}%</td></tr>`).join('')
    const jobRows = jobMetrics.map(j => `<tr><td>${j.job.title}</td><td>${j.job.department}</td><td>${j.applicants}</td><td>${j.hired}</td><td>${j.conversionRate}%</td></tr>`).join('')
    win.document.write(`<!doctype html><html><head><title>${title} - VelocityHire</title>
      <style>body{font-family:system-ui,sans-serif;padding:32px;color:#1C1C1C}h1{color:#0F766E;margin:0 0 4px}p.sub{color:#6B6B6B;font-size:13px;margin:0 0 24px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:24px}.card{border:1px solid #E8E4DD;border-radius:8px;padding:12px}.val{font-size:22px;font-weight:700}.lbl{font-size:11px;color:#6B6B6B;text-transform:uppercase}table{width:100%;border-collapse:collapse;margin-bottom:24px;font-size:13px}th,td{border-bottom:1px solid #E8E4DD;padding:8px;text-align:left}th{background:#F5F3EF}</style>
      </head><body>
      <h1>VelocityHire — ${title}</h1>
      <p class="sub">Range: ${dateRange} · Generated ${new Date().toLocaleDateString()}</p>
      <div class="grid">
        <div class="card"><div class="val">${overview?.totalApplicants ?? 0}</div><div class="lbl">Applicants</div></div>
        <div class="card"><div class="val">${overview?.hired ?? 0}</div><div class="lbl">Hired</div></div>
        <div class="card"><div class="val">${overview?.conversionRate ?? 0}%</div><div class="lbl">Conversion</div></div>
        <div class="card"><div class="val">${overview?.avgTimeToHire ?? 0}d</div><div class="lbl">Avg Time to Hire</div></div>
      </div>
      <h3>Hiring Funnel</h3>
      <table><thead><tr><th>Stage</th><th>Count</th><th>Rate</th></tr></thead><tbody>${funnelRows}</tbody></table>
      <h3>Job Performance</h3>
      <table><thead><tr><th>Job</th><th>Department</th><th>Applicants</th><th>Hired</th><th>Conversion</th></tr></thead><tbody>${jobRows || '<tr><td colspan="5">No jobs yet</td></tr>'}</tbody></table>
      </body></html>`)
    win.document.close()
    win.focus()
    win.print()
  }

  const monthlyData = trends.map(t => ({
    month: fmtMonthKey(t.month),
    applicants: t.applications,
    screened: t.screened,
    hired: t.hired,
  }))

  const sourceData = sources.map(s => ({ name: s.source, value: s.percentage }))

  const funnelTotal = funnel[0]?.count ?? 1

  return (
    <div className="min-h-full bg-[#FAF8F5] p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-[#1C1C1C] tracking-tight">Recruitment Analytics</h1>
          <p className="text-sm text-[#6B6B6B] mt-1">Track performance and optimize your hiring funnel</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-white border border-[#E8E4DD] rounded-lg p-0.5 gap-0.5">
            {DATE_RANGES.map(range => (
              <button key={range} onClick={() => setDateRange(range)}
                className={`px-3 py-1.5 rounded-md text-sm transition-all duration-150 cursor-pointer ${dateRange === range ? 'bg-[#F0FDFA] text-[#0F766E] font-medium' : 'text-[#6B6B6B] hover:text-[#1C1C1C]'}`}>
                {range}
              </button>
            ))}
          </div>
          <button onClick={handleExportCsv}
            className="flex items-center gap-2 border border-[#E8E4DD] bg-white text-[#1C1C1C] hover:bg-[#F5F3EF] px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-sm">
            <Download size={15} strokeWidth={1.5} />Export
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />) :
          [
            {
              label: 'Avg Time-to-Hire',
              value: (overview?.hired ?? 0) > 0 ? (overview?.avgTimeToHire ? `${overview.avgTimeToHire} days` : '< 1 day') : '—',
              change: null, icon: Clock,
            },
            {
              label: 'Total Applicants',
              value: overview?.totalApplicants?.toLocaleString() ?? '0',
              change: null, icon: TrendingUp,
            },
            {
              label: 'Hired',
              value: String(overview?.hired ?? 0),
              change: null, icon: Award,
            },
            {
              label: 'Conversion Rate',
              value: overview?.conversionRate != null ? `${overview.conversionRate}%` : '—',
              change: null, icon: DollarSign,
            },
          ].map(m => (
            <div key={m.label} className="bg-white border border-[#E8E4DD] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="p-2 rounded-lg bg-[#F5F3EF]">
                  <m.icon size={16} strokeWidth={1.5} className="text-[#6B6B6B]" />
                </div>
                {m.change && (
                  <div className="flex items-center gap-0.5 text-xs font-semibold text-[#16A34A]">
                    <ArrowDownRight size={13} strokeWidth={1.5} />{m.change}
                  </div>
                )}
              </div>
              <p className="text-2xl font-semibold text-[#1C1C1C]">{m.value}</p>
              <p className="text-xs font-medium text-[#6B6B6B] uppercase tracking-wide mt-0.5">{m.label}</p>
            </div>
          ))
        }
      </div>

      {/* Charts Top Row */}
      <div className="grid grid-cols-5 gap-6 mb-6">
        {/* Monthly Trend */}
        <div className="col-span-5 lg:col-span-3 bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-[#1C1C1C]">Monthly Hiring Trend</h3>
            <p className="text-xs text-[#6B6B6B] mt-0.5">Applicants, screened, and hired over time</p>
          </div>
          {loading ? <Skeleton className="h-72 rounded-lg" /> : monthlyData.length === 0 ? (
            <div className="h-72 flex items-center justify-center">
              <div className="text-center">
                <TrendingDown size={32} strokeWidth={1.5} className="text-[#D1C9BB] mx-auto mb-2" />
                <p className="text-sm text-[#9CA3AF]">No data yet for this period</p>
              </div>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={288}>
                <AreaChart data={monthlyData} margin={{ top: 4, right: 8, left: -20, bottom: 4 }}>
                  <defs>
                    {[['gradApps','#0F766E'],['gradScreen','#6B7280'],['gradHired','#16A34A']].map(([id, color]) => (
                      <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.12} />
                        <stop offset="95%" stopColor={color} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5F3EF" />
                  <XAxis dataKey="month" tick={{ fill: '#9CA3AF', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#9CA3AF', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="applicants" name="Applicants" stroke="#0F766E" strokeWidth={1.5} fill="url(#gradApps)" />
                  <Area type="monotone" dataKey="screened" name="Screened" stroke="#6B7280" strokeWidth={1.5} fill="url(#gradScreen)" />
                  <Area type="monotone" dataKey="hired" name="Hired" stroke="#16A34A" strokeWidth={1.5} fill="url(#gradHired)" />
                </AreaChart>
              </ResponsiveContainer>
              <div className="flex items-center gap-6 mt-3 justify-center">
                {[['#0F766E','Applicants'],['#6B7280','Screened'],['#16A34A','Hired']].map(([color, label]) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <div className="w-3 h-0.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="text-xs text-[#6B6B6B]">{label}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Sources Pie */}
        <div className="col-span-5 lg:col-span-2 bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#1C1C1C]">Candidate Sources</h3>
            <p className="text-xs text-[#6B6B6B] mt-0.5">Where candidates are coming from</p>
          </div>
          {loading ? <Skeleton className="h-48 rounded-lg" /> : sourceData.length === 0 || (overview?.totalApplicants ?? 0) === 0 ? (
            <div className="h-48 flex items-center justify-center">
              <p className="text-sm text-[#9CA3AF]">No applicants yet</p>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={sourceData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    {sourceData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #E8E4DD', borderRadius: '8px', fontSize: 12, color: '#1C1C1C' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-3">
                {sourceData.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i] }} />
                      <span className="text-sm text-[#6B6B6B]">{item.name}</span>
                    </div>
                    <span className="text-sm font-semibold text-[#1C1C1C]">{item.value}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Funnel */}
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm mb-6">
        <div className="mb-5">
          <h3 className="text-base font-semibold text-[#1C1C1C]">Hiring Funnel Conversion</h3>
          <p className="text-xs text-[#6B6B6B] mt-0.5">Candidate progression through your hiring pipeline</p>
        </div>
        {loading ? <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 rounded-lg" />)}</div> :
          funnel.length === 0 ? (
            <div className="py-8 text-center"><p className="text-sm text-[#9CA3AF]">No candidates in the pipeline yet</p></div>
          ) : (
            <>
              <div className="space-y-3">
                {funnel.map((item, i) => {
                  const widthPct = funnelTotal > 0 ? (item.count / funnelTotal) * 100 : 0
                  const opacity = 1 - i * 0.13
                  return (
                    <div key={item.stage} className="flex items-center gap-4">
                      <div className="w-24 text-sm text-[#6B6B6B] font-medium text-right flex-shrink-0">{capitalize(item.stage)}</div>
                      <div className="flex-1 h-8 bg-[#F5F3EF] rounded-lg overflow-hidden relative">
                        <div className="absolute inset-y-0 left-0 rounded-lg flex items-center px-3 transition-all duration-700"
                          style={{ width: `${Math.max(widthPct, 2)}%`, backgroundColor: `rgba(15,118,110,${opacity * 0.15 + 0.08})`, borderLeft: `3px solid rgba(15,118,110,${opacity})` }}>
                          <span className="text-sm font-semibold text-[#1C1C1C]">{item.count.toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="w-14 text-right flex-shrink-0">
                        <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-[#F5F3EF] text-[#6B6B6B]">{item.rate}%</span>
                      </div>
                    </div>
                  )
                })}
              </div>
              {overview && (
                <div className="flex items-center gap-4 mt-5 pt-4 border-t border-[#E8E4DD] text-xs text-[#6B6B6B]">
                  <span>Overall conversion: Applied to Hired</span>
                  <span className="text-[#16A34A] font-semibold">{overview.conversionRate}% conversion rate</span>
                </div>
              )}
            </>
          )
        }
      </div>

      {/* Job Breakdown */}
      {!loading && jobMetrics.length > 0 && (
        <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm mb-6">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#1C1C1C]">Performance by Job</h3>
            <p className="text-xs text-[#6B6B6B] mt-0.5">Applicant volume and hiring conversion per role</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F5F3EF] text-left text-xs uppercase text-[#6B6B6B]">
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Applicants</th>
                  <th className="px-4 py-2.5">Hired</th>
                  <th className="px-4 py-2.5">Conversion</th>
                </tr>
              </thead>
              <tbody>
                {jobMetrics.map(j => (
                  <tr key={j.job.id} className="border-t border-[#F5F3EF]">
                    <td className="px-4 py-3 font-medium text-[#1C1C1C]">{j.job.title}</td>
                    <td className="px-4 py-3 text-[#6B6B6B]">{j.job.department}</td>
                    <td className="px-4 py-3 capitalize text-[#6B6B6B]">{j.job.status}</td>
                    <td className="px-4 py-3 text-[#1C1C1C]">{j.applicants}</td>
                    <td className="px-4 py-3 text-[#16A34A] font-medium">{j.hired}</td>
                    <td className="px-4 py-3 text-[#0F766E] font-medium">{j.conversionRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Download Reports */}
      <div className="bg-white border border-[#E8E4DD] rounded-xl p-6 shadow-sm">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-[#1C1C1C]">Download Reports</h3>
          <p className="text-xs text-[#6B6B6B] mt-0.5">Export analytics as PDF for stakeholders</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {REPORTS.map(report => (
            <div key={report.title} className="border border-[#E8E4DD] rounded-xl p-4 flex items-start gap-3 hover:bg-[#F5F3EF] transition-colors">
              <div className="p-2 rounded-lg bg-[#F0FDFA] flex-shrink-0">
                <report.icon size={16} strokeWidth={1.5} className="text-[#0F766E]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-[#1C1C1C] text-sm">{report.title}</p>
                <p className="text-xs text-[#6B6B6B] mt-0.5 truncate">{report.desc}</p>
                <button onClick={() => handlePrintReport(report.title)}
                  className="flex items-center gap-1.5 mt-3 text-xs bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-1.5 rounded-lg transition-colors cursor-pointer font-medium">
                  <Download size={12} strokeWidth={1.5} />Download PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
