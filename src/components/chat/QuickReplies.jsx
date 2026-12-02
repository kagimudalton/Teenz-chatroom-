import { useState } from 'react'

const KEY = 'teenz_quick_replies'
const DEFAULTS = ['👍 Okay', 'On my way 🚶', "I'll call you back", 'Thanks! 🙏', 'Busy right now, talk later']

const load = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v } catch { /* ignore */ }
  return DEFAULTS
}

/** Saved replies sheet. Opened from the attach (+) menu, so it takes no space in the message bar. */
const QuickReplies = ({ open, onClose, onPick }) => {
  const [list, setList] = useState(load)
  const [draft, setDraft] = useState('')
  if (!open) return null

  const save = (next) => { setList(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* ignore */ } }
  const add = () => { const t = draft.trim(); if (!t || list.length >= 12) return; save([...list, t.slice(0, 120)]); setDraft('') }

  return (
    <div className="quick-replies-backdrop" onClick={onClose}>
      <div className="quick-replies-pop" onClick={(e) => e.stopPropagation()}>
        <div className="quick-replies-title">⚡ Quick replies</div>
        {list.map((r, i) => (
          <div key={i} className="quick-reply-row">
            <button type="button" className="quick-reply-text" onClick={() => { onPick(r); onClose() }}>{r}</button>
            <button type="button" className="quick-reply-del" title="Remove" onClick={() => save(list.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="quick-reply-add">
          <input value={draft} maxLength={120} placeholder="Add a reply…" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" onClick={add}>Add</button>
        </div>
      </div>
    </div>
  )
}

export default QuickReplies
