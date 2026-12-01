import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { checkAnnouncer, sendAnnouncement } from '../../services/announceService.js'

/** Only appears for the developer account: one message that reaches every user. */
const AnnounceBox = () => {
  const [info, setInfo] = useState(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { checkAnnouncer().then(setInfo).catch(() => setInfo(null)) }, [])
  if (!info?.admin) return null

  const send = async () => {
    if (!text.trim() || busy) return
    if (!window.confirm(`Send this to all ${info.users} users?`)) return
    setBusy(true)
    try {
      const r = await sendAnnouncement(text)
      toast.success(`Sent to ${r.delivered} users (${r.pushed} phone alerts)`)
      setText(''); setOpen(false)
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="security-settings">
      <h3>📣 Announcement</h3>
      {!open ? (
        <button type="button" className="auth-submit-btn" onClick={() => setOpen(true)}>Message every user ({info.users})</button>
      ) : (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} placeholder="Write the message everyone will receive…" style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" className="auth-submit-btn" disabled={busy || !text.trim()} onClick={send}>{busy ? 'Sending…' : 'Send to everyone'}</button>
            <button type="button" onClick={() => setOpen(false)} style={{ padding: '0 14px' }}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}

export default AnnounceBox
