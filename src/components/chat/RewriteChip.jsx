import { useState } from 'react'
import toast from 'react-hot-toast'
import { rewriteWithLyra } from '../../services/aiService.js'

const TONES = [['fix', '✅', 'Fix it'], ['friendly', '😊', 'Friendlier'], ['short', '✂️', 'Shorter'], ['funny', '😄', 'Funnier'], ['casual', '😎', 'More casual']]

/** A small "Improve with Lyra" pill above the text box. Only sends the words you are typing, and only when you tap it. */
const RewriteChip = ({ text, onApply }) => {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (text.trim().length < 4) return null
  const go = async (tone) => {
    setBusy(true)
    try { const r = await rewriteWithLyra(text.trim(), tone); if (r) onApply(r); setOpen(false) }
    catch (e) { toast.error(e.message || 'Lyra could not do that') } finally { setBusy(false) }
  }
  return (
    <div className="rw-wrap" onClick={(e) => e.stopPropagation()}>
      {open && (
        <div className="rw-menu">
          {TONES.map(([k, ic, l]) => <button key={k} type="button" disabled={busy} onClick={() => go(k)}><i>{ic}</i>{l}</button>)}
        </div>
      )}
      <button type="button" className="rw-pill" aria-label="Improve with Lyra" title="Improve with Lyra" onClick={() => setOpen((v) => !v)}>{busy ? '…' : '✨'}</button>
    </div>
  )
}

export default RewriteChip
