import React, { useState } from 'react'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from '../components/StaleBanner.jsx'
import Revalidating from '../components/Revalidating.jsx'
import { money, signed, plClass } from '../format.js'
import { FOLLOW_KEY, loadFollow } from '../followData.js'
import { Field, NumberInput } from './add/ui.jsx'

function Line({ label, value, className }) {
  return (
    <div className="row">
      <span className="muted">{label}</span>
      <span className={'tnums ' + (className || '')}>{value}</span>
    </div>
  )
}

const Signed = ({ label, value }) => <Line label={label} value={signed(value)} className={plClass(value)} />
const empty = (text) => <div className="card muted">{text}</div>

function Wealth({ data }) {
  return (
    <>
      {data.history.length === 0 && empty('أول شهر هيتحفظ يوم 1 من الشهر الجاى.')}
      {data.history.map((h) => {
        const change = data.changes.find((c) => c.month === h.month)
        return (
          <div className="card" key={h.month}>
            <div className="row"><span className="sym">{h.month}</span><span className="muted">{h.status}</span></div>
            <Line label="صافى الثروة (جنيه)" value={money(h.netEgp)} />
            <Line label="صافى الثروة (دولار)" value={money(h.netUsd)} />
            <Line label="تساوى دهب (جرام)" value={money(h.goldGrams)} />
            {change && (
              <>
                <Signed label="التغيير" value={change.change} />
                <Signed label="من الدخل ناقص المصاريف" value={change.saved} />
                <Signed label="من أسعار الكريبتو" value={change.market} />
                <Signed label="من سعر العملات" value={change.fx} />
                <Signed label="حاجات تانية" value={change.other} />
              </>
            )}
          </div>
        )
      })}
    </>
  )
}

function Income({ data }) {
  const parts = (bucket) => Object.keys(bucket).map((name) => <Line key={name} label={'· ' + name} value={money(bucket[name])} />)
  return (
    <>
      {data.income.length === 0 && empty('مفيش دخل أو مصاريف لسه.')}
      {data.income.map((m) => (
        <div className="card" key={m.month}>
          <div className="row"><span className="sym">{m.month}</span><span className="muted">{m.estimated ? 'العملات بسعر النهارده' : ''}</span></div>
          <Line label="الدخل" value={money(m.totalIncome)} />
          {parts(m.income)}
          <Line label="المصاريف" value={money(m.totalExpenses)} />
          {parts(m.expenses)}
          <Signed label="الصافى" value={m.net} />
        </div>
      ))}
    </>
  )
}

// Simple what-if: savings pile up in pounds, crypto and foreign parts grow at the given rates.
function Forecast({ data }) {
  const [input, setInput] = useState(() => {
    const recent = data.income.filter((m) => m.month < data.today.slice(0, 7)).slice(0, 6)
    const average = recent.length ? recent.reduce((t, m) => t + m.net, 0) / recent.length : 0
    return { monthly: String(Math.round(average)), crypto: '0', currency: '0', inflation: '0' }
  })
  const set = (key) => (value) => setInput({ ...input, [key]: value })
  const n = (key) => Number(input[key]) || 0
  const s = data.summary
  const foreignCash = s.fiatEgp - (s.fiat.EGP || 0)

  return (
    <>
      <div className="card">
        <Field label="ادخار شهرى بالجنيه"><NumberInput value={input.monthly} onChange={set('monthly')} /></Field>
        <Field label="عائد الكريبتو فى السنة %"><NumberInput value={input.crypto} onChange={set('crypto')} /></Field>
        <Field label="زيادة سعر العملات فى السنة %"><NumberInput value={input.currency} onChange={set('currency')} /></Field>
        <Field label="التضخم فى السنة %"><NumberInput value={input.inflation} onChange={set('inflation')} /></Field>
      </div>
      {[1, 3, 5].map((years) => {
        const fx = Math.pow(1 + n('currency') / 100, years)
        const total = (s.fiat.EGP || 0) + s.otherEgp + n('monthly') * 12 * years +
          (s.cryptoEgp * Math.pow(1 + n('crypto') / 100, years) + foreignCash + s.receivableEgp - s.payableEgp) * fx
        return (
          <div className="card" key={years}>
            <div className="section-title">بعد {years === 1 ? 'سنة' : years + ' سنين'}</div>
            <Line label="صافى الثروة بالجنيه" value={money(total)} />
            <Line label="بقيمة النهارده" value={money(total / Math.pow(1 + n('inflation') / 100, years))} />
          </div>
        )
      })}
      <div className="muted" style={{ fontSize: 12 }}>دى حسبة على افتراضاتك، مش توقع مضمون.</div>
    </>
  )
}

const VIEWS = { wealth: Wealth, income: Income, forecast: Forecast }

export default function Insights({ view }) {
  const { data, loading, isRevalidating, error, staleError } = useCachedLoader(FOLLOW_KEY, loadFollow)
  const View = VIEWS[view]

  return (
    <>
      {loading && <div className="spinner" />}
      {error && <div className="card">تعذّر التحميل: {error}</div>}
      <Revalidating on={isRevalidating} />
      <StaleBanner error={staleError} />
      {data && data.missing.length > 0 && <div className="banner">أسعار ناقصة، فالإجمالى مش كامل: {data.missing.join('، ')}</div>}
      {data && <View data={data} />}
    </>
  )
}
