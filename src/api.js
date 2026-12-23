const LS_URL = 'amwaly_api_url'
const LS_TOKEN = 'amwaly_api_token'

// Prefilled so the user only needs to paste the token.
const DEFAULT_URL =
  'https://script.google.com/macros/s/AKfycbzlEtSiZT-B6sLqDtOmxqCtuFcX3LY3rmuWR-FWGAH1WPMcl3rti0yepnNLSWDRZYoj0w/exec'

export function getConfig() {
  return {
    url: localStorage.getItem(LS_URL) || DEFAULT_URL,
    token: localStorage.getItem(LS_TOKEN) || ''
  }
}

export function setConfig(url, token) {
  localStorage.setItem(LS_URL, (url || '').trim())
  localStorage.setItem(LS_TOKEN, (token || '').trim())
}

export function isConfigured() {
  const c = getConfig()
  return !!(c.url && c.token)
}

// Every call is a POST so the token never appears in a URL. JSON goes as text/plain
// to avoid a CORS preflight on Apps Script.
export async function call(action, payload = {}, config = getConfig()) {
  const { url, token } = config
  if (!url || !token) throw new Error('not_configured')
  for (const field of ['amount', 'amountTo', 'entryPrice', 'exitPrice', 'price', 'quantity', 'closedQuantity', 'fees', 'stopLoss', 'takeProfit', 'capital']) {
    const value = payload[field]
    if (value != null && value !== '' && (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim()) || !Number.isFinite(Number(value)))) {
      throw new Error('اكتب الرقم كامل، زي ١٢٫٥٠، من غير فواصل آلاف')
    }
  }
  let pendingKey, requestId
  if (/^(add|update|delete|close)/.test(action)) {
    const input = new TextEncoder().encode(JSON.stringify([url, action, payload]))
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input))
    pendingKey = 'amwaly_pending_' + Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
    requestId = localStorage.getItem(pendingKey) || crypto.randomUUID()
    localStorage.setItem(pendingKey, requestId)
  }
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, ...payload, requestId })
  })
  const data = await res.json()
  if (pendingKey && (data.ok || data.retrySafe === true)) localStorage.removeItem(pendingKey)
  // The server answers a resent request from its receipt. Only the user knows whether it was a
  // resend or a second, identical entry.
  if (pendingKey && data.ok && data.duplicate) {
    if (window.confirm('العملية دي اتسجلت قبل كده، وماتسجلتش تانى.\nلو دى عملية جديدة مطابقة ليها، دوس موافق عشان تتسجل.')) {
      return call(action, payload, config)
    }
  }
  if (pendingKey && data.needsReview &&
      window.confirm(data.error + '\nلو راجعت السجل وملقتهاش، دوس موافق عشان تتسجل من جديد.')) {
    localStorage.removeItem(pendingKey)
    return call(action, payload, config)
  }
  if (!data.ok) {
    const err = new Error(data.error || 'request_failed')
    err.data = data
    throw err
  }
  return data
}

export const api = {
  summary: () => call('summary'),
  // summary + portfolio + zakat in one answer; older servers answer unknown_action (see homeData.js).
  home: () => call('home'),
  portfolio: () => call('portfolio'),
  zakat: () => call('zakat'),
  formOptions: () => call('formOptions'),
  report: (report, params = {}) => call('reports', { report, ...params }),
  openTrades: () => call('openTrades'),
  refresh: () => call('refresh'),

  addTransaction: (payload) => call('addTransaction', payload),
  addInvestmentTrade: (payload) => call('addInvestmentTrade', payload),
  addTrade: (payload) => call('addTrade', payload),
  closeTrade: (payload) => call('closeTrade', payload),
  addEntryPlan: (payload) => call('addEntryPlan', payload),
  addDebt: (payload) => call('addDebt', payload),
  history: () => call('history'),
  followUp: () => call('followUp'),
  salary: () => call('salary'),
  updateSalary: (payload) => call('updateSalary', payload),
  addPlanning: (payload) => call('addPlanning', payload),
  updatePlanning: (payload) => call('updatePlanning', payload),
  deletePlanning: (payload) => call('deletePlanning', payload),
  updateEntry: (payload) => call('updateEntry', payload),
  deleteEntry: (payload) => call('deleteEntry', payload)
}
