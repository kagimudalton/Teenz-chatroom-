import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { listRooms, joinRoom, seedRooms } from '../../services/roomsService.js'

/** Public rooms anyone can join: a way to meet people without knowing a username. */
const RoomsModal = ({ onClose, onOpenRoom }) => {
  const { user } = useAuth()
  const [rooms, setRooms] = useState(null)
  const [busy, setBusy] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let r = await listRooms()
        if (!r.length) { await seedRooms(); r = await listRooms() }
        if (alive) setRooms(r)
      } catch (e) { if (alive) { setRooms([]); setErr(e.message || 'Could not load rooms') } }
    })()
    return () => { alive = false }
  }, [])

  const open = async (room) => {
    setBusy(room.id)
    try {
      if (!room.members?.includes(user.uid)) await joinRoom(room.id, user.uid)
      onOpenRoom({ ...room, members: [...(room.members || []), user.uid] })
    } catch { toast.error('Could not join that room') } finally { setBusy(null) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>🏠 Rooms</h2><button className="modal-close" onClick={onClose}>✕</button></div>
        <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)', padding: '0 4px 8px' }}>Join a room to meet people. Tap someone's name there to message them. Be kind, you can block or report anyone.</p>
        {rooms === null && <p style={{ padding: 12 }}>Loading…</p>}
        {err && <p style={{ padding: 12, color: '#ff8a8a' }}>{err}</p>}
        {rooms?.map((r) => (
          <button key={r.id} onClick={() => open(r)} disabled={busy === r.id}
            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '12px 10px', borderRadius: 14, background: 'rgba(255,255,255,.06)', border: '1px solid var(--border)', marginBottom: 8 }}>
            <b>{r.name}</b>
            <small style={{ display: 'block', color: 'var(--text-muted)' }}>{r.description} · {r.members?.length || 0} members{r.members?.includes(user.uid) ? ' · joined' : ''}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

export default RoomsModal
