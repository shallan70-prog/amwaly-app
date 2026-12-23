import { useState, useEffect, useCallback, useRef } from 'react'
import { getCached, setCached, nextSeq, storeFetched, outdatedSince } from './cache.js'

// Shows cached data instantly, then revalidates in the background only if the cache is
// older than its stale time (or was marked out of date after a save). Makes tab
// navigation feel instant.
const STALE_MS = {
  summary: 60000,
  portfolio: 180000,
  zakat: 180000,
  history: 180000,
  followUp: 180000,
  salary: 60000
}
const REPORT_STALE_MS = 180000
const DEFAULT_STALE_MS = 30000

function staleMsFor(key) {
  if (key.startsWith('report_')) return REPORT_STALE_MS
  return STALE_MS[key] || DEFAULT_STALE_MS
}

export function isFresh(key, entry) {
  return !!entry && entry.ts > 0 && Date.now() - entry.ts < staleMsFor(key)
}

// One request per key at a time: a screen asking for what is already on the way joins it.
// A request that left before a save or a reset is not joined; a new one is sent.
const inflight = new Map()

export function fetchIntoCache(key, fetchFn) {
  const running = inflight.get(key)
  if (running && running.valid()) return running.promise

  const startedAt = Date.now()
  const startSeq = nextSeq()
  const entry = { valid: () => !outdatedSince(key, startSeq) }
  entry.promise = (async () => {
    try {
      const fresh = await fetchFn()
      const result = storeFetched(key, fresh, startedAt, startSeq)
      // A save happened while this was on the way: ask once more, so the screen ends current.
      if (result === 'stale') await fetchIntoCache(key, fetchFn)
    } finally {
      if (inflight.get(key) === entry) inflight.delete(key)
    }
  })()
  inflight.set(key, entry)
  return entry.promise
}

// Fills the cache without showing anything (used behind the lock screen).
export function prefetch(key, fetchFn) {
  if (isFresh(key, getCached(key))) return
  fetchIntoCache(key, fetchFn).catch(() => { /* the screen asks again when shown */ })
}

export function useCachedLoader(key, fetchFn) {
  const fnRef = useRef(fetchFn)
  fnRef.current = fetchFn
  const runRef = useRef(0)

  const initial = getCached(key)
  const [data, setData] = useState(initial ? initial.data : null)
  const [loading, setLoading] = useState(!initial)
  // Old data is on screen while a newer copy is on the way: shown as "بيحدّث...".
  const [isRevalidating, setRevalidating] = useState(false)
  const [error, setError] = useState('')
  // A failed refresh while old data is on screen: shown as a warning, never hidden.
  const [staleError, setStaleError] = useState('')

  const run = useCallback(async (force) => {
    const id = ++runRef.current
    const cached = getCached(key)
    setData(cached ? cached.data : null)
    setError('')
    if (!force && isFresh(key, cached)) {
      setLoading(false)
      setRevalidating(false)
      setStaleError('')
      return
    }
    setLoading(!cached)
    setRevalidating(!!cached)
    try {
      await fetchIntoCache(key, () => fnRef.current())
      if (id !== runRef.current) return
      const now = getCached(key)
      setData(now ? now.data : null)
      setStaleError('')
    } catch (e) {
      if (id !== runRef.current) return
      if (getCached(key)) setStaleError(e.message || 'error')
      else setError(e.message || 'error')
    }
    setLoading(false)
    setRevalidating(false)
  }, [key])

  useEffect(() => {
    run(false)
    // A late answer for an old key or an unmounted screen must not touch this one.
    return () => { runRef.current += 1 }
  }, [run])

  return {
    data,
    loading,
    isRevalidating,
    error,
    staleError,
    reload: () => run(true),
    mutate: (d) => { setCached(key, d); setData(d); setStaleError('') }
  }
}
