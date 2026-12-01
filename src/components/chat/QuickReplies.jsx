import { useState } from 'react'

const KEY = 'teenz_quick_replies'
const DEFAULTS = ['👍 Okay', 'On my way 🚶', "I'll call you back", 'Thanks! 🙏', 'Busy right now, talk later']

const load = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v } catch { /* ignore */ }
  return DEFAULTS
}

/** ⚡ button: pick a saved reply to drop into the message box. Replies are kept on this device. */
const QuickReplies = ({ onPick }) => {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(load)
  const [draft, setDraft] = useState('')

  const save = (next) => { setList(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* ignore */ } }
  const add = () => { const t = draft.trim(); if (!t || list.length >= 12) return; save([...list, t.slice(0, 120)]); setDraft('') }

  return (
    <div style={{ position: 'relative', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="emoji-trigger-btn" title="Quick replies" onClick={() => setOpen(v => !v)}>⚡</button>
      {open && (
        <div className="quick-replies-pop">
          <div className="quick-replies-title">Quick replies</div>
          {list.map((r, i) => (
            <div key={i} className="quick-reply-row">
              <button type="button" className="quick-reply-text" onClick={() => { onPick(r); setOpen(false) }}>{r}</button>
              <button type="button" className="quick-reply-del" title="Remove" onClick={() => save(list.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="quick-reply-add">
            <input value={draft} maxLength={120} placeholder="Add a reply…" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
            <button type="button" onClick={add}>Add</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default QuickReplies
