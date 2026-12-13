import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { checkAnnouncer, sendAnnouncement } from '../../services/announceService.js'
import { uploadToCloudinary } from '../../services/cloudinaryService.js'
import { STORY_BACKGROUNDS } from '../stories/TextStoryComposer.jsx'

/** Only appears for the developer account: post as Amiko Team (message, status or both) with text, photo or video. */
const AnnounceBox = () => {
  const [info, setInfo] = useState(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [mode, setMode] = useState('message')
  const [bg, setBg] = useState(STORY_BACKGROUNDS[0].key)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => { checkAnnouncer().then(setInfo).catch(() => setInfo(null)) }, [])
  if (!info?.admin) return null

  const kind = file ? (file.type.startsWith('video') ? 'video' : file.type.startsWith('audio') ? 'audio' : 'image') : null
  const effMode = kind === 'audio' ? 'message' : mode
  const reset = () => { setText(''); setFile(null); setOpen(false) }

  const send = async () => {
    if ((!text.trim() && !file) || busy) return
    const where = effMode === 'status' ? 'as a status' : mode === 'both' ? `to all ${info.users} users and as a status` : `to all ${info.users} users`
    if (!window.confirm(`Send this as Amiko Team ${where}?`)) return
    setBusy(true)
    try {
      const mediaURL = file ? await uploadToCloudinary(file, kind) : null
      const r = await sendAnnouncement({ text, mediaURL, mediaType: kind, mode: effMode, background: bg })
      toast.success(effMode === 'status' ? 'Status posted as Amiko Team' : `Sent to ${r.delivered} users (${r.pushed} phone alerts)${r.status ? ' + status' : ''}`)
      reset()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  const chip = (id, label) => <button key={id} type="button" className={`set-chip-btn ${mode === id ? 'active' : ''}`} style={mode === id ? { outline: '2px solid var(--accent-purple)' } : null} onClick={() => setMode(id)}>{label}</button>

  return (
    <div className="security-settings">
      <h3>📣 Post as Amiko Team</h3>
      {!open ? (
        <button type="button" className="auth-submit-btn" onClick={() => setOpen(true)}>Write a post ({info.users} users)</button>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>{chip('message', '💬 Message')}{chip('status', '⭕ Status')}{chip('both', '💬+⭕ Both')}</div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} placeholder={file ? 'Caption (optional)…' : 'Write what everyone will see…'} style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
          {file && (
            <div style={{ marginTop: 8, position: 'relative' }}>
              {kind === 'audio' ? <audio src={URL.createObjectURL(file)} controls style={{ width: '100%' }} /> : kind === 'video' ? <video src={URL.createObjectURL(file)} controls style={{ width: '100%', borderRadius: 12, maxHeight: 220 }} /> : <img src={URL.createObjectURL(file)} style={{ width: '100%', borderRadius: 12, maxHeight: 220, objectFit: 'cover' }} />}
              <button type="button" onClick={() => setFile(null)} style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,.6)', color: '#fff', borderRadius: 99, width: 28, height: 28 }}>✕</button>
            </div>
          )}
          {!file && mode !== 'message' && (
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              {STORY_BACKGROUNDS.map((b) => <button key={b.key} type="button" aria-label={b.key} onClick={() => setBg(b.key)} style={{ width: 30, height: 30, borderRadius: '50%', background: b.css, outline: bg === b.key ? '2px solid var(--text-primary)' : 'none', outlineOffset: 2 }} />)}
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setFile(f) }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ padding: '0 14px' }}>📎 Photo / video / voice</button>
            <button type="button" className="auth-submit-btn" disabled={busy || (!text.trim() && !file)} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
            <button type="button" onClick={reset} style={{ padding: '0 14px' }}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}

export default AnnounceBox
