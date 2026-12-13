import { useState } from 'react'
import { encodePlan } from '../../utils/plan.js'
import toast from 'react-hot-toast'

const niceTime = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Make a "Plan it" card: a question and up to 6 options (words, or a date and time). */
const PlanModal = ({ onClose, onSend, initial }) => {
  const [q, setQ] = useState(initial ? `Re: ${initial.q}`.slice(0, 120) : '')
  const [opts, setOpts] = useState(initial ? [{ t: '', at: null }, { t: '', at: null }] : [{ t: '', at: null }, { t: '', at: null }])
  const [busy, setBusy] = useState(false)
  const set = (i, patch) => setOpts((o) => o.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const send = async () => {
    const o = opts.filter((x) => x.t.trim())
    if (!q.trim()) return toast.error('What are you planning?')
    if (o.length < 2) return toast.error('Add at least two options')
    setBusy(true)
    try { await onSend(encodePlan({ q: q.trim(), o })); onClose() } catch (e) { toast.error(e.message || 'Could not send'); setBusy(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>{initial ? '💡 Your suggestion' : '📅 Plan it'}</h2><button className="modal-close" onClick={onClose}>✕</button></div>
        <div className="profile-content" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What are we planning? (Movie night?)" maxLength={120} />
          {opts.map((o, i) => (
            <div key={i} style={{ display: 'flex', gap: 6 }}>
              <input style={{ flex: 1 }} value={o.t} onChange={(e) => set(i, { t: e.target.value, at: null })} placeholder={`Option ${i + 1}`} maxLength={60} />
              <label className="plan-time" title="Pick a date and time">🕒
                <input type="datetime-local" onChange={(e) => { const ms = new Date(e.target.value).getTime(); if (ms) set(i, { t: niceTime(ms), at: ms }) }} />
              </label>
            </div>
          ))}
          {opts.length < 6 && <button type="button" className="set-chip-btn" onClick={() => setOpts((o) => [...o, { t: '', at: null }])}>+ Add option</button>}
          <button type="button" className="auth-submit-btn" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send plan'}</button>
        </div>
      </div>
    </div>
  )
}
export default PlanModal
