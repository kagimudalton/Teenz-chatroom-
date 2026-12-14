import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { activeWalkId, subscribeWalk, finishWalk, extendWalk, startTracking, stopTracking, isTracking } from '../../services/walkService.js'

/** Shown at the top while I'm on a Safe walk: arrive, add time, or stop. */
const WalkBar = ({ onArrived }) => {
  const [id, setId] = useState(activeWalkId())
  const [walk, setWalk] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => { const h = () => setId(activeWalkId()); window.addEventListener('teenz-walk', h); return () => window.removeEventListener('teenz-walk', h) }, [])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!id) { setWalk(null); return undefined }
    if (!isTracking()) startTracking(id) // resume after the app was reopened
    return subscribeWalk(id, (w) => { setWalk(w); if (!w || w.status !== 'active') stopTracking() })
  }, [id])
  if (!id || !walk || walk.status !== 'active') return null
  const left = Math.round((walk.dueAt - Date.now()) / 60000)
  return (
    <div className="walk-bar">
      <span>🚶 Safe walk · {left > 0 ? `${left} min left` : 'overdue'}</span>
      <button type="button" onClick={() => extendWalk(id, walk.dueAt, 10).then(() => toast('+10 minutes'))}>+10</button>
      <button type="button" className="go" onClick={async () => { await finishWalk(id, 'arrived'); await onArrived?.(walk); toast.success('Glad you made it! 🎉') }}>I’ve arrived</button>
    </div>
  )
}
export default WalkBar
