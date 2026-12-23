import React from 'react'
import { useCachedLoader } from '../useCachedLoader.js'
import StaleBanner from './StaleBanner.jsx'
import { money } from '../format.js'
import { FOLLOW_KEY, availableAfterDeposits } from '../followData.js'
import { loadHomeFollow } from '../homeData.js'

// The home screen's short view of what is coming: gold value, free money, dues and deposits.
export default function FollowCard({ onOpen }) {
  const { data, staleError } = useCachedLoader(FOLLOW_KEY, loadHomeFollow)
  if (!data) return null

  const ending = data.deposits.filter((d) => d.daysLeft <= 30)

  return (
    <div className="card">
      <div className="section-title">متابعة</div>
      <StaleBanner error={staleError} />
      {data.summary.goldGrams > 0 && (
        <div className="row"><span>تساوى دهب عيار 24</span><span className="tnums">{money(data.summary.goldGrams)} جرام</span></div>
      )}
      {data.deposits.length > 0 && (
        <div className="row"><span>المتاح بعد الودايع</span><span className="tnums">{money(availableAfterDeposits(data))} EGP</span></div>
      )}
      {data.upcoming.slice(0, 3).map((u) => (
        <div className="row" key={u.id + u.date}>
          <span className={u.overdue ? 'neg' : ''}>{u.name} · {u.date}</span>
          <span className="tnums">{money(u.amount)} {u.currency}</span>
        </div>
      ))}
      {ending.map((d) => (
        <div className="row" key={d.id}>
          <span className="neg">وديعة {d.bank} · {d.end}</span>
          <span className="tnums">{money(d.amount)} {d.currency}</span>
        </div>
      ))}
      <button className="link-row" onClick={onOpen}>الودايع والالتزامات والأهداف</button>
    </div>
  )
}
