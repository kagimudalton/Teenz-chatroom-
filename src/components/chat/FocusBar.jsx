import { useEffect, useState } from 'react'
import { doc, onSnapshot, setDoc, updateDoc, deleteField, deleteDoc } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { scheduleNativeAlarm, cancelNativeAlarm } from '../../services/nativeNotify.js'
import toast from 'react-hot-toast'

const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
const CHOICES = [15, 25, 45, 60]

/** Study room: a shared focus timer for the whole group. Everyone who joins studies together and sees who is in. */
const FocusBar = ({ groupId, user, name, announce }) => {
  const ref = doc(db, 'groups', groupId, 'focus', 'current')
  const [f, setF] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [open, setOpen] = useState(false)
  const [topic, setTopic] = useState('')

  useEffect(() => onSnapshot(ref, (s) => setF(s.exists() ? s.data() : null), () => setF(null)), [groupId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  const active = f && f.endsAt > now
  const joined = f?.joined || {}
  const iAmIn = !!joined[user.uid]
  const people = Object.values(joined)

  const start = async (minutes) => {
    try {
      const startsAt = Date.now()
      await setDoc(ref, { startedBy: user.uid, topic: topic.trim().slice(0, 40), minutes, startsAt, endsAt: startsAt + minutes * 60000, joined: { [user.uid]: name } })
      scheduleNativeAlarm('focus-' + groupId, startsAt + minutes * 60000, '📚 Focus session done', 'Nice work. Time for a break.')
      announce?.(`📚 Focus session started${topic.trim() ? `: ${topic.trim()}` : ''} · ${minutes} min. Join in from the bar at the top!`)
      setOpen(false); setTopic('')
    } catch { toast.error('Could not start. Is the latest firestore.rules published?') }
  }
  const join = async () => {
    try { await updateDoc(ref, { [`joined.${user.uid}`]: name }); scheduleNativeAlarm('focus-' + groupId, f.endsAt, '📚 Focus session done', 'Nice work. Time for a break.') } catch { toast.error('Could not join') }
  }
  const leave = async () => { try { await updateDoc(ref, { [`joined.${user.uid}`]: deleteField() }); cancelNativeAlarm('focus-' + groupId) } catch { /* ignore */ } }
  const end = async () => { try { await deleteDoc(ref); cancelNativeAlarm('focus-' + groupId) } catch { /* ignore */ } }

  if (active) {
    const total = f.endsAt - f.startsAt
    const pct = Math.min(100, Math.max(0, ((now - f.startsAt) / total) * 100))
    return (
      <div className="focus-bar active">
        <div className="focus-top">
          <span className="focus-time">📚 {mmss(f.endsAt - now)}</span>
          <span className="focus-topic">{f.topic || 'Focus session'} · {people.length} studying</span>
          {iAmIn ? <button type="button" onClick={leave}>Leave</button> : <button type="button" className="go" onClick={join}>Join</button>}
          {f.startedBy === user.uid && <button type="button" onClick={end}>End</button>}
        </div>
        <div className="focus-track"><i style={{ width: `${pct}%` }} /></div>
        {people.length > 0 && <div className="focus-people">{people.slice(0, 8).join(' · ')}</div>}
      </div>
    )
  }
  if (f && f.endsAt <= now) {
    return (
      <div className="focus-bar done">
        <span>🎉 Session finished · {Object.keys(joined).length} studied together{f.topic ? ` (${f.topic})` : ''}</span>
        <button type="button" onClick={end}>Clear</button>
      </div>
    )
  }
  return (
    <div className="focus-bar idle">
      {!open ? <button type="button" className="focus-start" onClick={() => setOpen(true)}>📚 Start a focus session</button> : (
        <div className="focus-new">
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="What are we studying? (optional)" maxLength={40} />
          <div className="focus-choices">{CHOICES.map((m) => <button key={m} type="button" onClick={() => start(m)}>{m} min</button>)}<button type="button" onClick={() => setOpen(false)}>✕</button></div>
        </div>
      )}
    </div>
  )
}
export default FocusBar
