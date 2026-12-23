import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { applyFullRefresh, nextSeq } from './cache.js'

// The refresh on its way, shared by every button that starts one.
let running = null

// One full refresh at a time for the whole app. A screen opened while it runs shows it too.
// onDone gets the new summary, or null when a save came meanwhile and the numbers must be asked again.
export function useFullRefresh(showToast, onDone, onFail) {
  const [refreshing, setRefreshing] = useState(!!running)
  const shown = useRef(true)

  const follow = (request) => request.then(
    (summary) => { if (shown.current) { setRefreshing(false); if (onDone) onDone(summary) } },
    (e) => { if (shown.current) { setRefreshing(false); if (onFail) onFail(e) } }
  )

  useEffect(() => {
    shown.current = true
    if (running) follow(running)
    return () => { shown.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refresh = () => {
    if (running) return
    const startSeq = nextSeq()
    showToast('بيحدّث الأسعار...')
    setRefreshing(true)
    running = api.refresh().then((answer) => applyFullRefresh(answer, startSeq)).finally(() => { running = null })
    running.then(
      () => showToast('تم التحديث'),
      (e) => showToast(e.message === 'busy_try_again' ? 'فيه تحديث تانى شغال دلوقتى، جرّب تانى بعد شوية' : 'فشل التحديث')
    )
    follow(running)
  }

  return { refreshing, refresh }
}
