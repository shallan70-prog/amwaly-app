import React, { useState } from 'react'
import { api } from '../api.js'
import { applyWriteResult } from '../cache.js'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from '../components/StaleBanner.jsx'
import Revalidating from '../components/Revalidating.jsx'
import { money, signed, plClass } from '../format.js'
import { Field, NumberInput, TextInput, linkStyle } from './add/ui.jsx'

const loadSalary = () => api.salary().then((res) => res.data)
const TABS = [['month', 'الشهر'], ['settings', 'الإعدادات'], ['closed', 'الشهور المقفولة']]

function Line({ label, value, className }) {
  return (
    <div className="row">
      <span className="muted">{label}</span>
      <span className={'tnums ' + (className || '')}>{value}</span>
    </div>
  )
}

function Month({ data, send, saving }) {
  const [bank, setBank] = useState('')
  const m = data.current
  return (
    <>
      <div className="card">
        <div className="row">
          <span className="sym">{m.month}</span>
          <span className="muted">{m.trial ? 'تجربة، مش هيتسجل' : ''}</span>
        </div>
        <Line label="الراتب" value={money(m.salary, 2)} />
        <Line label="المصروف" value={money(m.spent, 2)} />
        <Line label="الفاضل" value={money(m.left, 2)} className={m.left < 0 ? 'neg' : 'pos'} />
      </div>
      {data.open.map((o) => (
        <div className="card" key={o.month}>
          <div className="section-title">{o.month} لسه مفتوح</div>
          <Line label={o.left >= 0 ? 'فاضل' : 'زيادة صرف'} value={money(Math.abs(o.left), 2)} />
          {o.reason && <div className="neg">{o.reason}</div>}
          {o.status === 'waiting' && (
            <>
              <select className="input" value={bank} onChange={(e) => setBank(e.target.value)} aria-label="البنك">
                <option value="">البنك الأساسى</option>
                {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <button className="btn primary block" disabled={saving}
                onClick={() => { if (window.confirm('تسجيل شهر ' + o.month + '؟')) send('approve', { month: o.month, bank }) }}>
                موافق، سجّل
              </button>
            </>
          )}
        </div>
      ))}
      {m.items.map((item) => (
        <div className="card" key={item.id}>
          <div className="row"><span className="sym">{item.name}</span><span className="tnums sym">{money(item.actual, 2)}</span></div>
          <Line label="الميزانية" value={money(item.budget, 2)} />
          {item.change !== 0 && <Line label="التغيير" value={signed(item.change)} className={plClass(-item.change)} />}
          {data.averages[item.id] !== undefined && <Line label="متوسط 3 شهور" value={money(data.averages[item.id])} />}
        </div>
      ))}
      <button className="btn block" disabled={saving} onClick={() => send('run', {})}>تحديث من السجل</button>
    </>
  )
}

function Settings({ data, send, saving }) {
  const [form, setForm] = useState(() => ({
    bank: data.settings.bank,
    minSalary: String(data.settings.minSalary),
    closeDay: String(data.settings.closeDay),
    limit: String(data.settings.limit),
    items: data.settings.items.map((i) => ({ id: i.id, name: i.name, amount: String(i.amount) }))
  }))
  const set = (key) => (value) => setForm({ ...form, [key]: value })
  const setItem = (n, key) => (value) => set('items')(form.items.map((item, i) => (i === n ? { ...item, [key]: value } : item)))
  const total = form.items.reduce((t, i) => t + (Number(i.amount) || 0), 0)

  return (
    <>
      <div className="card">
        <Field label="البنك الأساسى">
          <select className="input" value={form.bank} onChange={(e) => set('bank')(e.target.value)}>
            {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </Field>
        <Field label="أقل راتب"><NumberInput value={form.minSalary} onChange={set('minSalary')} /></Field>
        <Field label="يوم القفل"><NumberInput value={form.closeDay} onChange={set('closeDay')} /></Field>
        <Field label="حد الأمان"><NumberInput value={form.limit} onChange={set('limit')} /></Field>
      </div>
      {form.items.map((item, n) => (
        <div className="card" key={item.id || 'new' + n}>
          <Field label="البند"><TextInput value={item.name} onChange={setItem(n, 'name')} /></Field>
          <Field label="المبلغ فى الشهر"><NumberInput value={item.amount} onChange={setItem(n, 'amount')} /></Field>
          <button style={{ ...linkStyle, color: 'var(--danger)' }} onClick={() => set('items')(form.items.filter((_, i) => i !== n))}>مسح البند</button>
        </div>
      ))}
      <button className="btn block" onClick={() => set('items')([...form.items, { id: '', name: '', amount: '' }])}>+ بند جديد</button>
      <div className="card"><Line label="مجموع البنود" value={money(total, 2) + ' من ' + money(Number(form.minSalary) || 0)} /></div>
      <button className="btn primary block" disabled={saving} onClick={() => send('settings', form)}>{saving ? 'بيحفظ...' : 'حفظ الإعدادات'}</button>
    </>
  )
}

function Closed({ data, send, saving }) {
  const [edit, setEdit] = useState(null)

  const start = (m) => setEdit({ month: m.month, salary: String(m.salary), actuals: Object.fromEntries(m.items.map((i) => [i.id, String(i.actual)])) })
  const save = async (m) => {
    if (!window.confirm('تعديل شهر ' + m.month + '؟ لو اتسجلت عملية، هتتغير.')) return
    if (await send('edit', edit)) setEdit(null)
  }

  if (data.closed.length === 0) return <div className="card muted">مفيش شهور مقفولة لسه.</div>

  return data.closed.map((m) => (
    <div className="card" key={m.month}>
      <div className="row">
        <span className="sym">{m.month}</span>
        <span className="muted">{[m.trial ? 'تجربة' : '', m.edits.length ? 'اتعدل' : ''].filter(Boolean).join(' · ')}</span>
      </div>
      <Line label="الراتب" value={money(m.salary, 2)} />
      <Line label="المصروف" value={money(m.spent, 2)} />
      <Line label="الفاضل" value={money(m.left, 2)} className={m.left < 0 ? 'neg' : 'pos'} />
      <Line label="اللى اتسجل" value={m.recorded ? signed(m.recorded) + ' · ' + m.bank : '—'} />
      {edit && edit.month === m.month ? (
        <>
          <Field label="الراتب"><NumberInput value={edit.salary} onChange={(v) => setEdit({ ...edit, salary: v })} /></Field>
          {m.items.map((item) => (
            <Field label={item.name} key={item.id}>
              <NumberInput value={edit.actuals[item.id]} onChange={(v) => setEdit({ ...edit, actuals: { ...edit.actuals, [item.id]: v } })} />
            </Field>
          ))}
          <button className="btn primary block" disabled={saving} onClick={() => save(m)}>احفظ التعديل</button>
          <button className="btn block" disabled={saving} onClick={() => setEdit(null)}>إلغاء</button>
        </>
      ) : (
        <button style={linkStyle} onClick={() => start(m)}>تعديل</button>
      )}
    </div>
  ))
}

export default function Salary({ showToast, onBack }) {
  const { data, loading, isRevalidating, error, staleError, reload } = useCachedLoader('salary', loadSalary)
  const [tab, setTab] = useState('month')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [version, setVersion] = useState(0)

  const send = async (op, input) => {
    setSaving(true)
    setFailure('')
    let done = false
    try {
      await api.updateSalary({ op, input })
      // Closing or fixing a month can write a transaction, so every screen is out of date.
      applyWriteResult(null, ['portfolio', 'zakat', 'history', 'salary'])
      await reload()
      setVersion((v) => v + 1)
      showToast('تم')
      done = true
    } catch (e) {
      setFailure(e.message === 'busy_try_again' ? 'النظام مشغول، جرّب تانى بعد ثوانى' : e.message)
    }
    setSaving(false)
    return done
  }

  const View = { month: Month, settings: Settings, closed: Closed }[tab]

  return (
    <>
      <div className="topbar">
        <h1>الراتب</h1>
        <button onClick={onBack} style={linkStyle}>رجوع</button>
      </div>
      <div className="content">
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {TABS.map(([id, name]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setFailure('') }}>{name}</button>)}
        </div>
        {loading && <div className="spinner" />}
        {error && <div className="card">تعذّر التحميل: {error}</div>}
        <Revalidating on={isRevalidating} />
        <StaleBanner error={staleError} />
        {failure && <div className="neg" role="alert" style={{ margin: '4px 2px 10px' }}>{failure}</div>}
        {data && !data.ready && <div className="card muted">نظام الراتب لسه مابدأش. شغله من قايمة أموالى فى الشيت.</div>}
        {data && data.ready && <View key={tab + version} data={data} send={send} saving={saving} />}
      </div>
    </>
  )
}
