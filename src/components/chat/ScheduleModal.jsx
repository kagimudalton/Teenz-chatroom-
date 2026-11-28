import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { scheduleMessage, cancelScheduled, subscribeToScheduled } from '../../services/scheduledService.js'
import toast from 'react-hot-toast'

const pad = (n) => String(n).padStart(2, '0')
const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const atHour = (dayOffset, hour) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(hour, 0, 0, 0); return d.getTime() }

const ScheduleModal = ({ conversationId, receiverId, initialText, onClose, onScheduled }) => {
  const { user } = useAuth()
  const [text, setText] = useState(initialText || '')
  const [when, setWhen] = useState(toLocalInput(Date.now() + 60 * 60 * 1000))
  const [pending, setPending] = useState([])
  const [saving, setSaving] = useState(false)

  useEffect(() => subscribeToScheduled(user.uid, (all) => setPending(all.filter((i) => i.conversationId === conversationId))), [user.uid, conversationId])

  const quick = [
    { label: 'In 1 hour', ms: Date.now() + 3600000 },
    { label: 'Tonight 8 PM', ms: atHour(0, 20) },
    { label: 'Tomorrow 8 AM', ms: atHour(1, 8) },
  ].filter((q) => q.ms > Date.now() + 60000)

  const handleSchedule = async () => {
    setSaving(true)
    try {
      await scheduleMessage(user.uid, { conversationId, receiverId, text, sendAt: new Date(when).getTime() })
      toast.success('Message scheduled 🕒')
      onScheduled?.()
      onClose()
    } catch (err) {
      toast.error(err.message || 'Could not schedule', { id: 'schedule-error' })
    } finally { setSaving(false) }
  }

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>🕒 Schedule message</h2><button className="modal-close" onClick={onClose}>✕</button></div>
        <div className="schedule-body">
          <textarea className="search-input schedule-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message to send later…" rows={3} maxLength={2000} />
          <div className="schedule-chips">
            {quick.map((q) => <button key={q.label} type="button" onClick={() => setWhen(toLocalInput(q.ms))}>{q.label}</button>)}
          </div>
          <input className="search-input" type="datetime-local" value={when} min={toLocalInput(Date.now() + 60000)} onChange={(e) => setWhen(e.target.value)} />
          <button className="auth-submit-btn" onClick={handleSchedule} disabled={saving || !text.trim()}>{saving ? 'Scheduling…' : 'Schedule'}</button>
          <p className="contact-hint" style={{ marginTop: 10 }}>Sends automatically at that time while Teenz Chat is open on one of your devices. If it's closed, it sends the next time you open the app.</p>
          {pending.length > 0 && (
            <div className="schedule-list">
              <h4>Waiting to send</h4>
              {pending.map((p) => (
                <div key={p.id} className="schedule-item">
                  <div>
                    <div className="schedule-item-text">{p.text}</div>
                    <div className="schedule-item-time">{p.failed ? '⚠️ Failed — ' : ''}{new Date(p.sendAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}</div>
                  </div>
                  <button className="contact-mini-btn" onClick={() => cancelScheduled(user.uid, p.id)} title="Cancel">🗑️</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

export default ScheduleModal
