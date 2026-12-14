import { useEffect, useState } from 'react'
import { decodeWalk } from '../../utils/walk.js'
import { subscribeWalk } from '../../services/walkService.js'
import { scheduleNativeAlarm, cancelNativeAlarm } from '../../services/nativeNotify.js'

const ago = (ms) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago` }
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** The Safe walk card in the chat: live status for both people. */
const WalkCard = ({ text, myUid, otherName }) => {
  const w = decodeWalk(text)
  const [walk, setWalk] = useState(undefined)
  const [, tick] = useState(0)
  useEffect(() => { if (!w) return undefined; return subscribeWalk(w.id, setWalk) }, [w?.id])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20000); return () => clearInterval(t) }, [])

  const isWatcher = !!walk && walk.watcherId === myUid
  // the person following gets a phone alarm shortly after the due time, even if Amiko is closed
  useEffect(() => {
    if (!walk || !isWatcher) return
    const key = 'walk-' + walk.id
    if (walk.status === 'active') scheduleNativeAlarm(key, walk.dueAt + 5 * 60000, '🚶 Check on ' + (otherName || 'your friend'), 'No “arrived” yet. Open Amiko to see where they are, or call them.')
    else cancelNativeAlarm(key)
  }, [walk?.status, walk?.dueAt, isWatcher])

  if (!w) return <p className="msg-text">🚶 Safe walk</p>
  if (walk === undefined) return <div className="walk-card"><div className="walk-title">🚶 Safe walk</div><div className="walk-sub">Loading…</div></div>
  if (walk === null) return <div className="walk-card ended"><div className="walk-title">🚶 Safe walk</div><div className="walk-sub">This walk is no longer available.</div></div>

  const late = walk.status === 'active' && Date.now() > walk.dueAt
  const stale = walk.status === 'active' && walk.lastLoc && Date.now() - walk.lastLoc.at > 3 * 60000
  const cls = walk.status === 'arrived' ? 'ok' : walk.status === 'ended' ? 'ended' : late ? 'late' : 'live'
  const mine = walk.ownerId === myUid
  const map = walk.lastLoc ? `https://www.openstreetmap.org/?mlat=${walk.lastLoc.lat}&mlon=${walk.lastLoc.lng}#map=17/${walk.lastLoc.lat}/${walk.lastLoc.lng}` : null

  return (
    <div className={`walk-card ${cls}`}>
      <div className="walk-title">{walk.status === 'arrived' ? '✅ Arrived safe' : walk.status === 'ended' ? '🚶 Walk ended' : late ? '⚠️ Not arrived yet' : '🚶 Safe walk · live'}</div>
      {walk.note && <div className="walk-sub">{walk.note}</div>}
      {walk.status === 'active' && <div className="walk-sub">Expected by <b>{clock(walk.dueAt)}</b>{late ? ' (overdue)' : ''}</div>}
      {walk.status === 'active' && walk.lastLoc && <div className="walk-sub">Last location {ago(walk.lastLoc.at)}{stale ? ' · no update for a while' : ''}</div>}
      {walk.status === 'active' && isWatcher && map && <a className="walk-btn" href={map} target="_blank" rel="noreferrer">📍 See where {otherName || 'they'} {late || stale ? 'was' : 'are'}</a>}
      {walk.status === 'active' && mine && <div className="walk-sub">Only {otherName} can see you. Tap “I’ve arrived” in the bar at the top when you get there.</div>}
      {walk.status === 'active' && isWatcher && late && <div className="walk-warn">No “arrived” yet. Try calling them. If you can’t reach them and you’re worried, contact someone nearby or the local emergency number.</div>}
    </div>
  )
}
export default WalkCard
