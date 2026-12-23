import React, { useState } from 'react'
import { api } from '../api.js'
import { applyWriteResult } from '../cache.js'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from '../components/StaleBanner.jsx'
import Revalidating from '../components/Revalidating.jsx'
import { money, signed } from '../format.js'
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

const num = (value) => Number(value) || 0
const round = (value) => Math.round(value * 100) / 100

// The owner's settlement of a month, also used to fix one already settled.
function Settle({ data, month: m, send, saving, onDone }) {
  const closed = m.status === 'closed'
  const practice = m.month === data.current.month
  const [form, setForm] = useState(() => ({
    salary: String(m.salary),
    actuals: Object.fromEntries(m.items.map((i) => [i.id, String(i.actual)])),
    left: closed ? String(Math.max(0, m.recorded || 0)) : '',
    extra: String(closed ? Math.max(0, -(m.recorded || 0)) : 0),
    bank: m.bank || data.settings.bank
  }))
  const set = (key) => (value) => setForm({ ...form, [key]: value })

  const expected = round(num(form.salary) - m.items.reduce((t, i) => t + num(form.actuals[i.id]), 0))
  const diff = round(num(form.left) - num(form.extra))
  const unlogged = round(expected - diff)
  const result = 'المفروض فاضل ' + money(expected, 2) + (form.left === '' ? '' :
    '. هيتسجل: ' + (diff > 0 ? 'دخل ' + money(diff, 2) : diff < 0 ? 'مصروف ' + money(-diff, 2) : 'ولا حاجة') +
    (unlogged ? '. مصروف ماتسجلش: ' + money(unlogged, 2) : ''))

  const save = async () => {
    if (form.left === '') return window.alert('اكتب الفاضل معاك، وصفر لو مفيش')
    if (!window.confirm('شهر ' + m.month + '. ' + result + (practice ? '. دى تجربة، مفيش حاجة هتتسجل.' : '. تأكيد؟'))) return
    if (await send('settle', { month: m.month, ...form })) onDone()
  }

  return (
    <div className="card">
      <div className="section-title">{(closed ? 'تعديل' : 'تسوية') + ' شهر ' + m.month}</div>
      <Field label="الراتب"><NumberInput value={form.salary} onChange={set('salary')} /></Field>
      {m.items.map((item) => (
        <Field label={item.name} key={item.id}>
          <NumberInput value={form.actuals[item.id]} onChange={(v) => set('actuals')({ ...form.actuals, [item.id]: v })} />
        </Field>
      ))}
      <Field label="الفاضل معاك فعلا"><NumberInput value={form.left} onChange={set('left')} /></Field>
      <Field label="زودت من عندك"><NumberInput value={form.extra} onChange={set('extra')} /></Field>
      <Field label="البنك">
        <select className="input" value={form.bank} onChange={(e) => set('bank')(e.target.value)}>
          {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </Field>
      <div className="muted" style={{ marginBottom: 10 }}>{result}</div>
      <button className="btn primary block" disabled={saving} onClick={save}>{saving ? 'بيحفظ...' : closed ? 'احفظ التعديل' : 'سوّى واقفل'}</button>
      <button className="btn block" disabled={saving} onClick={onDone}>إلغاء</button>
    </div>
  )
}

function Month({ data, send, saving, current }) {
  const [settling, setSettling] = useState('')
  const m = data.current
  const form = (month) => <Settle data={data} month={month} send={send} saving={saving} onDone={() => setSettling('')} />
  return (
    <>
      {data.open.map((o) => (settling === o.month ? <React.Fragment key={o.month}>{form(o)}</React.Fragment> : (
        <div className="card" key={o.month}>
          <div className="section-title">{o.month} مستنى التسوية</div>
          <Line label="المفروض فاضل" value={money(o.left, 2)} />
          <button className="btn primary block" disabled={!current} onClick={() => setSettling(o.month)}>سوّى الشهر</button>
        </div>
      )))}
      <div className="card">
        <div className="row">
          <span className="sym">{m.month}</span>
          <span className="muted">{m.trial ? 'تجربة، مش هيتسجل' : ''}</span>
        </div>
        <Line label="الراتب" value={money(m.salary, 2)} />
        <Line label="المصروف" value={money(m.spent, 2)} />
        <Line label="الفاضل" value={money(m.left, 2)} className={m.left < 0 ? 'neg' : 'pos'} />
      </div>
      {m.items.map((item) => (
        <div className="card" key={item.id}>
          <div className="row">
            <span className="sym">{item.name}</span>
            <span className="muted">{item.fixed ? 'ثابت' : 'ميزانية'}</span>
          </div>
          <Line label="الميزانية" value={money(item.budget, 2)} />
          <Line label="المصروف" value={money(item.actual, 2)} />
          <Line label="الباقى" value={money(item.remaining, 2)} className={item.remaining < 0 ? 'neg' : ''} />
          {data.averages[item.id] !== undefined && <Line label="متوسط 3 شهور" value={money(data.averages[item.id])} />}
        </div>
      ))}
      <button className="btn block" disabled={saving} onClick={() => send('run', {})}>{saving ? 'بيحدّث...' : 'تحديث من السجل'}</button>
      {m.trial && (settling === m.month ? form(m) : <button className="btn block" disabled={!current} onClick={() => setSettling(m.month)}>جرّب التسوية</button>)}
    </>
  )
}

function Settings({ data, send, saving }) {
  const [form, setForm] = useState(() => ({
    bank: data.settings.bank,
    minSalary: String(data.settings.minSalary),
    remindDay: String(data.settings.remindDay),
    items: data.settings.items.map((i) => ({ id: i.id, name: i.name, amount: String(i.amount), fixed: !!i.fixed }))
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
        <Field label="يوم التذكير التانى"><NumberInput value={form.remindDay} onChange={set('remindDay')} /></Field>
      </div>
      {form.items.map((item, n) => (
        <div className="card" key={item.id || 'new' + n}>
          <Field label="البند"><TextInput value={item.name} onChange={setItem(n, 'name')} /></Field>
          <Field label="المبلغ فى الشهر"><NumberInput value={item.amount} onChange={setItem(n, 'amount')} /></Field>
          <Field label="النوع">
            <select className="input" value={String(item.fixed)} onChange={(e) => setItem(n, 'fixed')(e.target.value === 'true')}>
              <option value="false">ميزانية</option>
              <option value="true">ثابت</option>
            </select>
          </Field>
          <button style={{ ...linkStyle, color: 'var(--danger)' }} onClick={() => set('items')(form.items.filter((_, i) => i !== n))}>مسح البند</button>
        </div>
      ))}
      <button className="btn block" onClick={() => set('items')([...form.items, { id: '', name: '', amount: '', fixed: false }])}>+ بند جديد</button>
      <div className="card"><Line label="مجموع البنود" value={money(total, 2) + ' من ' + money(Number(form.minSalary) || 0)} /></div>
      <button className="btn primary block" disabled={saving} onClick={() => send('settings', form)}>{saving ? 'بيحفظ...' : 'حفظ الإعدادات'}</button>
    </>
  )
}

function Closed({ data, send, saving, current }) {
  const [edit, setEdit] = useState('')

  if (data.closed.length === 0) return <div className="card muted">مفيش شهور مقفولة لسه.</div>

  return data.closed.map((m) => (edit === m.month
    ? <Settle key={m.month} data={data} month={m} send={send} saving={saving} onDone={() => setEdit('')} />
    : (
      <div className="card" key={m.month}>
        <div className="row">
          <span className="sym">{m.month}</span>
          <span className="muted">{[m.trial ? 'تجربة' : '', m.edits.length ? 'اتعدل' : ''].filter(Boolean).join(' · ')}</span>
        </div>
        <Line label="الراتب" value={money(m.salary, 2)} />
        <Line label="المصروف" value={money(m.spent, 2)} />
        <Line label="الفاضل" value={money(m.left, 2)} className={m.left < 0 ? 'neg' : 'pos'} />
        <Line label="اللى اتسجل" value={m.recorded ? signed(m.recorded) + ' · ' + m.bank : '—'} />
        <button style={linkStyle} disabled={!current} onClick={() => setEdit(m.month)}>تعديل</button>
      </div>
    )))
}

export default function Salary({ showToast, onBack }) {
  const { data, loading, isRevalidating, error, staleError, mutate, reload } = useCachedLoader('salary', loadSalary)
  const [tab, setTab] = useState('month')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [version, setVersion] = useState(0)

  const send = async (op, input) => {
    setSaving(true)
    setFailure('')
    let done = false
    try {
      const res = await api.updateSalary({ op, input })
      // Closing or fixing a month can write a transaction, so every screen is out of date.
      applyWriteResult(null, ['portfolio', 'zakat', 'history', 'salary'])
      if (res.data) mutate(res.data)
      else await reload()
      setVersion((v) => v + 1)
      showToast('تم')
      done = true
    } catch (e) {
      setFailure(e.message === 'busy_try_again' ? 'النظام مشغول، جرّب تانى بعد ثوانى' : e.message)
    }
    setSaving(false)
    return done
  }

  // A form copies the numbers it opens on, so it waits for the current ones.
  const current = !isRevalidating && !staleError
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
        {data && staleError && !isRevalidating && <button className="btn block" onClick={reload}>جرّب تانى</button>}
        {data && data.ready && (tab !== 'settings' || current) &&
          <View key={tab + version} data={data} send={send} saving={saving} current={current} />}
      </div>
    </>
  )
}
