import React from 'react'

// Old numbers stay on screen while newer ones are on the way, and never look current:
// this line shows for as long as the refresh runs. A failed refresh shows StaleBanner instead.
export default function Revalidating({ on }) {
  if (!on) return null

  return <div className="revalidating" role="status">بيحدّث...</div>
}
