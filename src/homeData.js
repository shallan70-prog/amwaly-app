import { api } from './api.js'
import { nextSeq, storeFetched } from './cache.js'

// Home asks for summary, portfolio and zakat in one request when the server knows the
// "home" action. A server without it answers unknown_action: that is remembered for the
// session, so the extra request happens at most once, and the plain summary is used.
const NO_HOME_KEY = 'amwaly_no_home_action'
let noHome = false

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

// Returns the summary (stored by the caller under "summary"); portfolio and zakat from the
// same answer go straight into the cache, unless newer copies are already kept.
export async function loadHome() {
  if (!homeUnsupported()) {
    const startedAt = Date.now()
    const startSeq = nextSeq()
    try {
      const res = await api.home()
      if (res.summary) {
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
