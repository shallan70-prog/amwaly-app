// Simple stale-while-revalidate cache: in-memory + localStorage.
// Each entry is { data, ts }: ts is when the data was known to be current. ts 0 means
// "kept on screen but out of date" (after a save), so it is refreshed on the next look.
const mem = {}

// Orders requests, saves and resets inside this page, so an answer that left before a
// save or a reset is never taken as current (see storeFetched).
let seq = 0
const staleMarks = {}
let clearedSeq = 0

export function nextSeq() {
  seq += 1
  return seq
}

export function getCached(key) {
  if (mem[key]) return mem[key]
  try {
    const raw = localStorage.getItem('cache_' + key)
    if (raw) {
      mem[key] = JSON.parse(raw)
      return mem[key]
    }
  } catch (e) { /* ignore */ }
  return null
}

export function setCached(key, data, ts = Date.now()) {
  const entry = { data, ts }
  mem[key] = entry
  try { localStorage.setItem('cache_' + key, JSON.stringify(entry)) } catch (e) { /* ignore */ }
  return entry
}

// Everything the app saved on the phone, so nothing is left behind when the link or token changes.
export function clearAllCached() {
  clearedSeq = nextSeq()
  Object.keys(mem).forEach((k) => { delete mem[k] })
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('cache_')).forEach((k) => localStorage.removeItem(k))
  } catch (e) { /* ignore */ }
}

export function invalidate(keys) {
  keys.forEach((k) => {
    delete mem[k]
    try { localStorage.removeItem('cache_' + k) } catch (e) { /* ignore */ }
  })
}

// After a save: keep the old data on screen, but refresh it the next time it is looked at.
export function markStale(keys) {
  const s = nextSeq()
  keys.forEach((k) => {
    staleMarks[k] = s
    const entry = getCached(k)
    if (entry) setCached(k, entry.data, 0)
  })
}

export function isMarkedStale(entry) {
  return !!entry && entry.ts === 0
}

// True when a save to this key or a reset came after the request numbered startSeq left.
export function outdatedSince(key, startSeq) {
  return startSeq < clearedSeq || (staleMarks[key] || 0) > startSeq
}

// Stores an answer to a request that started at startedAt (time) / startSeq (nextSeq()).
// Returns 'dropped' when newer data is already kept or the app was reset meanwhile,
// 'stale' when a save happened while it was on the way (kept, but still out of date),
// otherwise 'fresh'.
export function storeFetched(key, data, startedAt, startSeq) {
  if (startSeq < clearedSeq) return 'dropped'
  const current = getCached(key)
  if (current && current.ts > startedAt) return 'dropped'
  if ((staleMarks[key] || 0) > startSeq) {
    setCached(key, data, 0)
    return 'stale'
  }
  setCached(key, data, startedAt)
  return 'fresh'
}

// What a save answered: the server may send the fresh summary and follow-up with it. Those are
// kept as current and only the other screens are refreshed; otherwise all of them are.
const REPORT_KEYS = ['Monthly Cash Flow', 'Investment Profit Stats', 'Trading Stats', 'Closed Trades by Period'].map(name => 'report_' + name).concat('followUp', 'salary')

// Keeps what a full refresh (sent at startSeq, see nextSeq) answered and returns its summary.
// After a save or a reset that came meanwhile the answer may be the older one: returns null,
// and the screens ask again.
export function applyFullRefresh(answer, startSeq) {
  const keys = ['portfolio', 'zakat', 'history', 'formOptions']
  if (outdatedSince('portfolio', startSeq)) {
    applyWriteResult(null, keys)
    return null
  }
  const { follow, ...summary } = answer
  applyWriteResult({ summary, follow }, keys)
  return summary
}

export function applyWriteResult(res, otherKeys) {
  const hasSummary = !!(res && res.summary)
  markStale([...new Set([...otherKeys, ...REPORT_KEYS, ...(hasSummary ? [] : ['summary'])])])
  if (hasSummary) setCached('summary', res.summary)
  if (res && res.follow) setCached('followUp', res.follow)
  return hasSummary
}
