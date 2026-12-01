import { useEffect, useState } from 'react'
import { checkForUpdate, startUpdate } from '../../services/updateService.js'

const EVERY = 30 * 60 * 1000

/** Shows "Update available" in the installed phone app. Checks on open and when you come back to the app. */
const UpdateBanner = () => {
  const [update, setUpdate] = useState(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let last = 0
    const run = async () => {
      if (Date.now() - last < EVERY) return
      last = Date.now()
      try { const u = await checkForUpdate(); if (u) { setUpdate(u); setHidden(false) } } catch { /* offline: try later */ }
    }
    run()
    const onVis = () => { if (document.visibilityState === 'visible') run() }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  if (!update || hidden) return null
  return (
    <div className="update-banner">
      <span>⬆️ New version available (build {update.build})</span>
      <button type="button" onClick={() => startUpdate(update.url)}>Update now</button>
      <button type="button" className="update-later" onClick={() => setHidden(true)}>Later</button>
    </div>
  )
}

export default UpdateBanner
