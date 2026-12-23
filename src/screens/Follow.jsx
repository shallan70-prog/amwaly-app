import React, { useState } from 'react'
import { api } from '../api.js'
import { markStale } from '../cache.js'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from '../components/StaleBanner.jsx'
import Revalidating from '../components/Revalidating.jsx'
import { money } from '../format.js'
import { FOLLOW_KEY, loadFollow, freeForDeposit, nextTerm } from '../followData.js'
import { Field, NumberInput, TextInput, linkStyle, todayText } from './add/ui.jsx'

const TABS = [
  ['deposit', 'الودايع'],
  ['obligation', 'الالتزامات'],
  ['goal', 'الأهداف'],
  ['reconcile', 'مطابقة البنك']
]
const REPEATS = [['once', 'مرة واحدة'], ['monthly', 'كل شهر'], ['yearly', 'كل سنة']]
const RENEWALS = [['manual', 'أنا أجددها'], ['auto', 'بتتجدد لوحدها']]
const ADD_LABEL = { deposit: '+ وديعة جديدة', obligation: '+ التزام جديد', goal: '+ هدف جديد', reconcile: '+ مطابقة جديدة' }

function emptyItem(type, data) {
  const today = todayText()
  if (type === 'deposit') return { bank: data.depositBanks[0], currency: 'EGP', amount: '', start: today, end: '', monthly: '', renew: 'manual' }
  if (type === 'obligation') return { name: '', amount: '', currency: 'EGP', repeat: 'once', date: today }
  if (type === 'goal') return { name: '', target: '', saved: '', currency: 'EGP', date: '' }
  return { account: data.accounts[0], currency: 'EGP', actual: '', date: today }
}

function Pick({ label, value, options, onChange }) {
  return (
    <Field label={label}>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => {
          const [id, name] = Array.isArray(o) ? o : [o, o]
          return <option key={id} value={id}>{name}</option>
        })}
      </select>
    </Field>
  )
}

function Day({ label, value, onChange }) {
  return (
    <Field label={label}>
      <input className="input" type="date" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

function Line({ label, value, className }) {
  return (
    <div className="row">
      <span className="muted">{label}</span>
      <span className={'tnums ' + (className || '')}>{value}</span>
    </div>
  )
}

function ItemForm({ type, data, item, id, onChange, onSave, onCancel, saving }) {
  const set = (key) => (value) => onChange({ ...item, [key]: value })
  const currency = <Pick label="العملة" value={item.currency} options={data.currencies} onChange={set('currency')} />
  const free = type === 'deposit' ? freeForDeposit(data, item.bank, item.currency, id) : 0
  const short = type === 'deposit' && Number(item.amount) > free + 0.005

  return (
    <div className="card">
      {type === 'deposit' && (
        <>
          <Pick label="البنك" value={item.bank} options={data.depositBanks} onChange={set('bank')} />
          {currency}
          <Field label="المبلغ"><NumberInput value={item.amount} onChange={set('amount')} /></Field>
          <div className={short ? 'neg' : 'muted'} role={short ? 'alert' : undefined} style={{ fontSize: 12, margin: '-4px 2px 8px' }}>
            {short ? 'المبلغ مش موجود فى البنك ده. اعمل Transfer الأول. ' : ''}المتاح للوديعة: {money(free, 2)} {item.currency}
          </div>
          <Day label="تاريخ البداية" value={item.start} onChange={set('start')} />
          <Day label="تاريخ الانتهاء" value={item.end} onChange={set('end')} />
          <Field label="العائد الشهرى المتوقع (اختيارى)"><NumberInput value={item.monthly} onChange={set('monthly')} /></Field>
          <Pick label="التجديد" value={item.renew} options={RENEWALS} onChange={set('renew')} />
        </>
      )}
      {type === 'obligation' && (
        <>
          <Field label="الالتزام"><TextInput value={item.name} onChange={set('name')} placeholder="مدارس، قسط…" /></Field>
          <Field label="المبلغ"><NumberInput value={item.amount} onChange={set('amount')} /></Field>
          {currency}
          <Pick label="التكرار" value={item.repeat} options={REPEATS} onChange={set('repeat')} />
          <Day label="أول ميعاد" value={item.date} onChange={set('date')} />
        </>
      )}
      {type === 'goal' && (
        <>
          <Field label="الهدف"><TextInput value={item.name} onChange={set('name')} /></Field>
          <Field label="المطلوب"><NumberInput value={item.target} onChange={set('target')} /></Field>
          <Field label="المحوّش له"><NumberInput value={item.saved} onChange={set('saved')} /></Field>
          {currency}
          <Day label="الميعاد" value={item.date} onChange={set('date')} />
        </>
      )}
      {type === 'reconcile' && (
        <>
          <Pick label="الحساب" value={item.account} options={data.accounts} onChange={set('account')} />
          {currency}
          <Field label="الرصيد الفعلى"><NumberInput value={item.actual} onChange={set('actual')} /></Field>
          <Day label="بتاريخ" value={item.date} onChange={set('date')} />
        </>
      )}
      <button className="btn primary block" onClick={onSave} disabled={saving}>{saving ? 'بيحفظ...' : 'حفظ فى الشيت'}</button>
      <button className="btn block" onClick={onCancel} disabled={saving}>إلغاء</button>
    </div>
  )
}

export default function Follow({ showToast, onBack }) {
  const { data, loading, isRevalidating, error, staleError, mutate, reload } = useCachedLoader(FOLLOW_KEY, loadFollow)
  const [type, setType] = useState('deposit')
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  const changeTab = (next) => { setType(next); setForm(null); setFailure('') }

  const send = async (action, payload, message) => {
    setSaving(true)
    setFailure('')
    try {
      const res = await api[action](payload)
      showToast(message)
      setForm(null)
      markStale([FOLLOW_KEY])
      if (res.follow) mutate(res.follow)
      else reload()
    } catch (e) {
      setFailure(e.message === 'busy_try_again' ? 'النظام مشغول، جرّب تانى بعد ثوانى'
        : e.message === 'entry_not_found' ? 'البند ده مش موجود. حدّث الشاشة' : e.message)
    }
    setSaving(false)
  }

  const save = () => form.id
    ? send('updatePlanning', { type, id: form.id, item: form.item }, 'تم التعديل')
    : send('addPlanning', { type, item: form.item }, 'تم الحفظ')

  const edit = (entry, changes) => {
    const item = emptyItem(type, data)
    Object.keys(item).forEach((key) => { if (entry[key] !== undefined) item[key] = String(entry[key]) })
    setFailure('')
    setForm({ id: entry.id, item: { ...item, ...changes } })
    window.scrollTo(0, 0)
  }

  const remove = (id, question) => {
    if (window.confirm(question)) send('deletePlanning', { type, id }, 'تم')
  }

  const actions = (entry, removeLabel, question) => (
    <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end', paddingTop: 6 }}>
      {type !== 'reconcile' && <button style={linkStyle} disabled={saving} onClick={() => edit(entry)}>تعديل</button>}
      {type === 'deposit' && <button style={linkStyle} disabled={saving} onClick={() => edit(entry, nextTerm(entry.start, entry.end))}>تجديد</button>}
      <button style={{ ...linkStyle, color: 'var(--danger)' }} disabled={saving} onClick={() => remove(entry.id, question)}>{removeLabel}</button>
    </div>
  )

  const empty = (text) => <div className="card muted">{text}</div>

  return (
    <>
      <div className="topbar">
        <h1>متابعة</h1>
        <button onClick={onBack} style={linkStyle}>رجوع</button>
      </div>
      <div className="content">
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {TABS.map(([id, name]) => <button key={id} className={type === id ? 'on' : ''} onClick={() => changeTab(id)}>{name}</button>)}
        </div>
        {loading && <div className="spinner" />}
        {error && <div className="card">تعذّر التحميل: {error}</div>}
        <Revalidating on={isRevalidating} />
        <StaleBanner error={staleError} />
        {failure && <div className="neg" role="alert" style={{ margin: '4px 2px 10px' }}>{failure}</div>}

        {data && (form
          ? <ItemForm type={type} data={data} id={form.id} item={form.item} saving={saving}
              onChange={(item) => setForm({ ...form, item })} onSave={save} onCancel={() => { setForm(null); setFailure('') }} />
          : <button className="btn primary block" style={{ marginBottom: 12 }} onClick={() => { setFailure(''); setForm({ id: '', item: emptyItem(type, data) }) }}>{ADD_LABEL[type]}</button>
        )}

        {data && type === 'deposit' && (
          <>
            {data.deposits.map((d) => (
              <div className="card" key={d.id}>
                <div className="row"><span className="sym">{d.bank}</span><span className="tnums sym">{money(d.amount, 2)} {d.currency}</span></div>
                <Line label="من" value={d.start} />
                <Line label="إلى" value={d.end} />
                <Line label="فاضل" value={d.daysLeft < 0 ? 'خلصت' : d.daysLeft + ' يوم'} className={d.daysLeft <= 30 ? 'neg' : ''} />
                {d.monthly > 0 && <Line label="العائد المتوقع فى الشهر" value={money(d.monthly, 2)} />}
                <Line label="التجديد" value={d.renew === 'auto' ? 'لوحدها' : 'يدوى'} />
                {actions(d, 'إنهاء', 'إنهاء الوديعة؟ الفلوس هتفضل فى البنك زى ما هى.')}
              </div>
            ))}
            {data.deposits.length === 0 && empty('مفيش ودايع.')}
            {data.bankSplit.length > 0 && <div className="section-title">فلوس كل بنك</div>}
            {data.bankSplit.map((b) => (
              <div className="card" key={b.bank + b.currency}>
                <div className="row"><span className="sym">{b.bank}</span><span className="muted">{b.currency}</span></div>
                <Line label="الرصيد" value={money(b.balance, 2)} />
                <Line label="منه ودايع" value={money(b.deposited, 2)} />
                <Line label="المتاح" value={money(b.free, 2) + (b.free < 0 ? ' (الرصيد أقل من الوديعة)' : '')} className={b.free < 0 ? 'neg' : ''} />
              </div>
            ))}
          </>
        )}

        {data && type === 'obligation' && (
          <>
            {data.upcoming.length > 0 && (
              <div className="card">
                <div className="section-title">الجاى خلال سنة</div>
                {data.upcoming.map((u) => (
                  <Line key={u.id + u.date} label={u.date + ' · ' + u.name} value={money(u.amount, 2) + ' ' + u.currency} className={u.overdue ? 'neg' : ''} />
                ))}
              </div>
            )}
            {data.obligations.map((o) => (
              <div className="card" key={o.id}>
                <div className="row"><span className="sym">{o.name}</span><span className="tnums">{money(o.amount, 2)} {o.currency}</span></div>
                <Line label="التكرار" value={(REPEATS.find((r) => r[0] === o.repeat) || ['', ''])[1]} />
                <Line label="أول ميعاد" value={o.date} />
                {actions(o, 'مسح', 'مسح الالتزام؟')}
              </div>
            ))}
            {data.obligations.length === 0 && empty('مفيش التزامات.')}
          </>
        )}

        {data && type === 'goal' && (
          <>
            {data.goals.map((g) => (
              <div className="card" key={g.id}>
                <div className="row"><span className="sym">{g.name}</span><span className="tnums">{money(g.target)} {g.currency}</span></div>
                <Line label="المحوّش" value={money(g.saved) + ' (' + money(g.percent * 100) + '%)'} />
                <Line label="الباقى" value={money(g.left)} />
                <Line label="المطلوب كل شهر" value={money(g.monthly)} />
                <Line label="الميعاد" value={g.date} />
                {actions(g, 'مسح', 'مسح الهدف؟')}
              </div>
            ))}
            {data.goals.length === 0 && empty('مفيش أهداف.')}
          </>
        )}

        {data && type === 'reconcile' && (
          <>
            {data.reconciliations.map((r) => (
              <div className="card" key={r.id}>
                <div className="row"><span className="sym">{r.account}</span><span className="muted">{r.date} · {r.currency}</span></div>
                <Line label="الفعلى" value={money(r.actual, 2)} />
                <Line label="فى الشيت" value={money(r.expected, 2)} />
                <Line label="الفرق" value={r.difference === 0 ? 'مطابق' : money(r.difference, 2)} className={r.difference === 0 ? 'pos' : 'neg'} />
                {actions(r, 'مسح', 'مسح المطابقة؟')}
              </div>
            ))}
            {data.reconciliations.length === 0 && empty('اكتب رصيد البنك الفعلى عشان تقارنه بالشيت.')}
          </>
        )}
      </div>
    </>
  )
}
