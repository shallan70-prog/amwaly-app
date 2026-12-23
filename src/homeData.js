import { api } from './api.js'
import { getCached, nextSeq, storeFetched } from './cache.js'
import { FOLLOW_KEY, loadFollow } from './followData.js'
import { fetchIntoCache, isFresh } from './useCachedLoader.js'

// Home asks for summary, follow-up, portfolio and zakat in one request when the server knows the
// "home" action. A server without it answers unknown_action: that is remembered for the
// session, so the extra request happens at most once, and the plain summary is used.
const NO_HOME_KEY = 'amwaly_no_home_action'
let noHome = false
// False once a home answer came without the follow-up (an older server): the card asks for it alone.
let homeHasFollow = true

function homeUnsupported() {
  if (noHome) return true
  try { noHome = sessionStorage.getItem(NO_HOME_KEY) === '1' } catch (e) { /* ignore */ }
  return noHome
}

function rememberNoHome() {
  noHome = true
  try { sessionStorage.setItem(NO_HOME_KEY, '1') } catch (e) { /* ignore */ }
}

function isUnknownHome(e) {
  return e && e.message === 'unknown_action' && e.data && e.data.action === 'home'
}

// Returns the summary (stored by the caller under "summary"); the rest of the same answer
// goes straight into the cache, unless newer copies are already kept.
export async function loadHome() {
  if (!homeUnsupported()) {
    const startedAt = Date.now()
    const startSeq = nextSeq()
    try {
      const res = await api.home()
      if (res.summary) {
        homeHasFollow = !!res.follow
        if (res.follow) storeFetched(FOLLOW_KEY, res.follow, startedAt, startSeq)
        if (res.portfolio) storeFetched('portfolio', res.portfolio, startedAt, startSeq)
        if (res.zakat) storeFetched('zakat', res.zakat, startedAt, startSeq)
        return res.summary
      }
    } catch (e) {
      if (!isUnknownHome(e)) throw e
      rememberNoHome()
    }
  }
  return api.summary()
}

// Home's follow-up card: its data comes with the home answer, so it joins that request.
export async function loadHomeFollow() {
  if (homeHasFollow && !homeUnsupported()) {
    await fetchIntoCache('summary', loadHome)
    const kept = getCached(FOLLOW_KEY)
    if (isFresh(FOLLOW_KEY, kept)) return kept.data
  }
  return loadFollow()
}
