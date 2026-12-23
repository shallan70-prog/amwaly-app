import React, { useState, useCallback, useEffect } from 'react'
import { isConfigured } from './api.js'
import { prefetch } from './useCachedLoader.js'
import { loadHome } from './homeData.js'
import {
  lockEnabled, isSessionUnlocked, markUnlocked,
  noteHidden, notePageHide, consumeLeaveOnResume, consumeLeaveOnStartup, upgradeLegacyPin
} from './lock.js'
import BottomNav from './components/BottomNav.jsx'
import Home from './screens/Home.jsx'
import Portfolio from './screens/Portfolio.jsx'
import Zakat from './screens/Zakat.jsx'
import Reports from './screens/Reports.jsx'
import More from './screens/More.jsx'
import Follow from './screens/Follow.jsx'
import Salary from './screens/Salary.jsx'
import Lock from './screens/Lock.jsx'
import Onboarding from './screens/Onboarding.jsx'
import Add from './screens/add/Add.jsx'

export default function App() {
  const [configured, setConfigured] = useState(isConfigured())
  const [locked, setLocked] = useState(() => {
    consumeLeaveOnStartup()
    return lockEnabled() && !isSessionUnlocked()
  })
  const [lockKey, setLockKey] = useState(0)
  const [tab, setTab] = useState('home')
  const [addOpen, setAddOpen] = useState(false)
  const [dataKey, setDataKey] = useState(0)
  const [toast, setToast] = useState('')

  const showToast = useCallback((msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }, [])

  useEffect(() => { upgradeLegacyPin() }, [])

  // Lock every time the app is left and returned to, but not on an in-app refresh.
  // Leaving is detected from timestamps written at hide time (see lock.js). Bumping
  // lockKey remounts the Lock screen so the fingerprint prompt opens again even when
  // the user left from the Lock screen itself.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        noteHidden()
      } else if (consumeLeaveOnResume() && lockEnabled()) {
        setLocked(true)
        setLockKey((k) => k + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', notePageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', notePageHide)
    }
  }, [])

  // While the lock screen is up, fetch the home summary into the cache so Home opens on
  // current numbers. Nothing from it is shown until the app is unlocked.
  useEffect(() => {
    if (configured && locked) prefetch('summary', loadHome)
  }, [configured, locked, lockKey])

  if (!configured) {
    return <Onboarding onCancel={isConfigured() ? () => setConfigured(true) : undefined} onDone={() => { setConfigured(true); setLocked(lockEnabled()) }} />
  }

  if (locked) {
    return <Lock key={lockKey} onUnlock={() => { markUnlocked(); setLocked(false) }} />
  }

  if (addOpen) {
    // The screens remount (and read the cache again) only when something was saved.
    return (
      <Add
        showToast={showToast}
        onClose={() => setAddOpen(false)}
        onSaved={() => { setAddOpen(false); setDataKey((k) => k + 1) }}
      />
    )
  }

  return (
    <div className="app">
      {tab === 'home' && <Home key={dataKey} showToast={showToast} setTab={setTab} />}
      {tab === 'portfolio' && <Portfolio key={dataKey} showToast={showToast} />}
      {tab === 'zakat' && <Zakat key={dataKey} showToast={showToast} />}
      {tab === 'reports' && <Reports key={dataKey} showToast={showToast} />}
      {tab === 'more' && <More showToast={showToast} setTab={setTab} onReset={() => setConfigured(false)} />}

      {tab === 'follow' && <Follow key={dataKey} showToast={showToast} onBack={() => setTab('home')} />}

      {tab === 'salary' && <Salary key={dataKey} showToast={showToast} onBack={() => setTab('more')} />}

      <BottomNav tab={tab} setTab={setTab} onAdd={() => setAddOpen(true)} />
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
