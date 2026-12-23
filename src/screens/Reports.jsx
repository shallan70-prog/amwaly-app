import React, { useState } from 'react'
import { api } from '../api.js'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from '../components/StaleBanner.jsx'
import Revalidating from '../components/Revalidating.jsx'
import Insights from './Insights.jsx'

const REPORTS = [
  { id: 'Monthly Cash Flow', name: 'التدفّق الشهرى' },
  { id: 'Investment Profit Stats', name: 'أرباح الاستثمار' },
  { id: 'Trading Stats', name: 'إحصائيات التداول' },
  { id: 'Closed Trades by Period', name: 'الصفقات المغلقة' }
]

const VIEWS = [['tables', 'تقارير'], ['wealth', 'ثروتى'], ['income', 'الدخل والمصاريف'], ['forecast', 'التوقعات']]

// Made once: building a formatter for every cell is what makes a long report slow to draw.
const DAY_TIME = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' })
const PERCENT = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 })
const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const COIN_NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 })

function formatReportCell(report, row, column) {
  const value = row[column]
  const format = report.numberFormats?.find(rule => column + 1 >= rule.column && column + 1 < rule.column + (rule.columns || 1))
  if (format?.format.startsWith('yyyy') && value) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) return DAY_TIME.format(date)
  }
  if (typeof value !== 'number') return String(value ?? '')
  const metricPercent = column === 1 && (String(row[0]).endsWith('%') || row[0] === 'Win Rate')
  if (metricPercent || format?.format.includes('%')) {
    return PERCENT.format(value)
  }
  return (format?.format.includes('00000000') ? COIN_NUMBER : NUMBER).format(value)
}

export default function Reports() {
  const [view, setView] = useState('tables')

  return (
    <>
      <div className="topbar"><h1>التقارير</h1></div>
      <div className="content">
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {VIEWS.map(([id, name]) => <button key={id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{name}</button>)}
        </div>
        {view === 'tables' ? <Tables /> : <Insights view={view} />}
      </div>
    </>
  )
}

function Tables() {
  const [sel, setSel] = useState(REPORTS[0].id)
  const { data, loading, isRevalidating, error, staleError } = useCachedLoader('report_' + sel, () => api.report(sel))
  const report = data && data.report

  return (
    <>
        <select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>
          {REPORTS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>

        {loading && <div className="spinner" />}
        {error && <div className="card">تعذّر التحميل: {error}</div>}
        <Revalidating on={isRevalidating} />
        <StaleBanner error={staleError} />
        {report && (
          <div className="card" style={{ overflowX: 'auto', padding: '8px 10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, whiteSpace: 'nowrap' }}>
              <thead>
                <tr>
                  {report.headers.map((h, i) => (
                    <th key={i} style={{ textAlign: 'right', padding: '6px 8px', color: 'var(--text-2)', borderBottom: '1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="tnums" style={{ padding: '6px 8px', borderBottom: '0.5px solid var(--border)' }}>{formatReportCell(report, row, ci)}</td>
                    ))}
                  </tr>
                ))}
                {(report.summaryRows || []).map((row, ri) => (
                  <tr key={'s' + ri} style={{ fontWeight: 600 }}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="tnums" style={{ padding: '6px 8px' }}>{formatReportCell(report, row, ci)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {report.rows.length === 0 && <div className="muted" style={{ padding: 8 }}>لا توجد بيانات للفترة.</div>}
          </div>
        )}
    </>
  )
}
