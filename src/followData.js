import { api } from './api.js'

// Everything the sheet's report center shows: obligations, goals, deposits, bank matching,
// monthly wealth, income and expenses. Kept in the cache under this key.
export const FOLLOW_KEY = 'followUp'
export const loadFollow = () => api.followUp().then((res) => res.data)

// What a deposit's bank can still put into a deposit, leaving out the one being edited.
export function freeForDeposit(data, bank, currency, id) {
  const row = data.bankSplit.find((b) => b.bank === bank && b.currency === currency)
  const own = data.deposits.find((d) => d.id === id && d.bank === bank && d.currency === currency)
  return Math.max(0, (row ? row.free : 0) + (own ? own.amount : 0))
}

// The next term of a deposit: it starts where this one ends and lasts as many months.
export function nextTerm(start, end) {
  const from = start.split('-').map(Number)
  const to = end.split('-').map(Number)
  const term = Math.max(1, (to[0] - from[0]) * 12 + to[1] - from[1])
  const last = new Date(Date.UTC(to[0], to[1] + term, 0)).getUTCDate()
  const next = new Date(Date.UTC(to[0], to[1] - 1 + term, Math.min(to[2], last)))
  return { start: end, end: next.toISOString().slice(0, 10) }
}

// Money held in the accounts and stable coins, less what is marked as deposits.
export function availableAfterDeposits(data) {
  const deposited = data.deposits.reduce((total, d) => total + d.amount * (d.currency === 'EGP' ? 1 : data.rates[d.currency] || 0), 0)
  return data.summary.availableEgp - deposited
}
