import { useState } from 'react'
import toast from 'react-hot-toast'
import { startWalk } from '../../services/walkService.js'
import { encodeWalk } from '../../utils/walk.js'

const OPTIONS = [10, 20, 30, 45, 60, 90]

/** Start a Safe walk: this one person can follow where you are until you say you arrived. */
const WalkModal = ({ me, other, otherName, onClose, onSend }) => {
  const [minutes, setMinutes] = useState(20)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const go = async () => {
    setBusy(true)
    try {
      const id = await startWalk({ ownerId: me, watcherId: other, minutes, note, who: otherName })
      await onSend(encodeWalk({ id, m: minutes, n: note }))
      toast.success(`${otherName} can now follow your walk`)
      onClose()
    } catch (e) { toast.error(e.message || 'Could not start'); setBusy(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>🚶 Safe walk</h2><button className="modal-close" onClick={onClose}>✕</button></div>
        <div className="profile-content" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '.9rem' }}>
            Only <b>{otherName}</b> can see where you are, and only until you tap “I’ve arrived”. If you haven’t arrived in time, their phone reminds them to check on you.
          </p>
          <div>
            <div style={{ fontSize: '.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>I expect to arrive in</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {OPTIONS.map((m) => <button key={m} type="button" className={`set-chip-btn ${minutes === m ? 'active' : ''}`} onClick={() => setMinutes(m)}>{m} min</button>)}
            </div>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where to? (e.g. Walking home from school)" maxLength={80} />
          <p style={{ margin: 0, fontSize: '.78rem', color: 'var(--text-muted)' }}>
            On the Amiko phone app, tracking keeps going in the background and a “Safe walk is on” notification stays visible until you arrive. In a browser, keep Amiko open with the screen on. Your position is not end-to-end encrypted like messages, but only you and {otherName} can read it, and it’s cleared when you arrive.
          </p>
          <button type="button" className="auth-submit-btn" disabled={busy} onClick={go}>{busy ? 'Finding you…' : 'Start walk'}</button>
        </div>
      </div>
    </div>
  )
}
export default WalkModal
