import React, { useState, useEffect } from 'react'
import { applyFullRefresh } from '../cache.js'
import { api } from '../api.js'
import {
  lockEnabled, hasPin, setPin, clearLock,
  biometricSupported, biometricEnabled, registerBiometric, markUnlocked
} from '../lock.js'

export default function More({ showToast, onReset, setTab }) {
  const [pinInput, setPinInput] = useState('')
  const [bioOk, setBioOk] = useState(false)
  const [, force] = useState(0)

  useEffect(() => { biometricSupported().then(setBioOk) }, [])

  const fullRefresh = async () => {
    showToast('بيحدّث كل البيانات...')
    try { applyFullRefresh(await api.refresh()); showToast('تم التحديث الكامل') }
    catch (e) { showToast(e.message === 'busy_try_again' ? 'التحديث التلقائى شغال دلوقتى، جرّب تانى بعد شوية' : 'فشل: ' + e.message) }
  }

  const savePin = async () => {
    if (!/^\d{4,6}$/.test(pinInput)) { showToast('الرقم 4 لـ 6 أرقام'); return }
    await setPin(pinInput); markUnlocked(); setPinInput(''); force((n) => n + 1)
    showToast('تم تفعيل القفل')
  }

  const enableBio = async () => {
    if (!hasPin()) { showToast('عيّن رقم PIN أولًا'); return }
    try { await registerBiometric(); markUnlocked(); force((n) => n + 1); showToast('تم تفعيل البصمة') }
    catch (e) { showToast('تعذّر تفعيل البصمة') }
  }

  const disable = () => { clearLock(); force((n) => n + 1); showToast('تم إلغاء القفل') }

  return (
    <>
      <div className="topbar"><h1>المزيد</h1></div>
      <div className="content">
        <button className="btn primary block" onClick={fullRefresh}>↻ تحديث كل البيانات</button>
        <button className="btn block" onClick={() => setTab('reports')}>📊 التقارير</button>
        <button className="btn block" onClick={() => setTab('salary')}>💵 الراتب</button>
        <button className="btn block" onClick={() => setTab('follow')}>📌 متابعة: الودايع والالتزامات والأهداف</button>

        <div className="card" style={{ marginTop: 14 }}>
          <div className="section-title">قفل التطبيق</div>
          <div className="row">
            <span>الحالة</span>
            <span className={lockEnabled() ? 'pos' : 'muted'}>{lockEnabled() ? 'مفعّل' : 'غير مفعّل'}</span>
          </div>
          {!hasPin() ? (
            <>
              <label className="field" htmlFor="pin-input">رقم PIN (4 لـ 6 أرقام)</label>
              <input id="pin-input" className="input" inputMode="numeric" maxLength={6} value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))} placeholder="••••" />
              <button className="btn" onClick={savePin}>تفعيل القفل برقم</button>
            </>
          ) : (
            <>
              <div className="row">
                <span>البصمة</span>
                <span className={biometricEnabled() ? 'pos' : 'muted'}>
                  {biometricEnabled() ? 'مفعّلة' : bioOk ? 'متاحة' : 'غير مدعومة'}
                </span>
              </div>
              {bioOk && !biometricEnabled() && (
                <button className="btn block" onClick={enableBio}>تفعيل فتح بالبصمة</button>
              )}
              <button className="btn block" onClick={disable}>إلغاء القفل</button>
            </>
          )}
        </div>

        <div className="card">
          <div className="section-title">الاتصال</div>
          <button className="btn" onClick={() => { onReset() }}>تغيير الرابط / المفتاح</button>
        </div>

        <div className="muted" style={{ textAlign: 'center', fontSize: 11, marginTop: 8 }}>أموالى · إصدار 0.1</div>
      </div>
    </>
  )
}
