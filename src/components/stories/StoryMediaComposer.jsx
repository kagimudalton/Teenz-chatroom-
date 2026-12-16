import { useEffect, useMemo, useRef, useState } from 'react'
import StoryOverlays from './StoryOverlays.jsx'

const COLORS = ['#ffffff', '#111111', '#ff4d6d', '#ffd93d', '#2ee59d', '#3aa0ff', '#b79cff']
const SIZES = [{ l: 'S', v: 5 }, { l: 'M', v: 7.5 }, { l: 'L', v: 11 }]

/** Step between choosing a photo/video and posting it: write on it, add a caption. */
const StoryMediaComposer = ({ file, type, onPost, onCancel, busy }) => {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [items, setItems] = useState([])
  const [sel, setSel] = useState(null)
  const [draft, setDraft] = useState('')
  const [color, setColor] = useState('#ffffff')
  const [size, setSize] = useState(7.5)
  const [caption, setCaption] = useState('')
  const [allowReshare, setAllowReshare] = useState(false)

  const addText = () => {
    if (!draft.trim()) return
    setItems((a) => [...a, { str: draft.trim().slice(0, 80), x: 50, y: 45, color, size }])
    setSel(items.length); setDraft('')
  }
  const vref = useRef(null)
  const [mute, setMute] = useState(false)
  const tryPlay = () => { const v = vref.current; if (!v) return; v.muted = mute; v.play().catch(() => { v.muted = true; setMute(true); v.play().catch(() => {}) }) }
  const styleSelected = (patch) => { if (sel != null) setItems((a) => a.map((o, i) => (i === sel ? { ...o, ...patch } : o))) }

  return (
    <div className="story-composer" onClick={(e) => e.stopPropagation()}>
      <div className="sc-top">
        <button type="button" onClick={onCancel} disabled={busy}>✕</button>
        {type !== 'image' && <button type="button" onClick={() => { const v = vref.current; const m = !mute; setMute(m); if (v) { v.muted = m; v.play().catch(() => {}) } }}>{mute ? '🔇' : '🔊'}</button>}
        <button type="button" className="sc-post" disabled={busy} onClick={() => onPost(caption.trim(), items, allowReshare)}>{busy ? 'Posting…' : 'Post status ➤'}</button>
      </div>
      <div className="sc-stage" onClick={() => setSel(null)}>
        <div className="sc-frame">
          {type === 'image' ? <img src={url} alt="" /> : <video ref={vref} src={url} autoPlay loop muted={mute} playsInline onLoadedData={tryPlay} />}
          <StoryOverlays items={items} editable selected={sel} onSelect={setSel} onMove={(i, x, y) => setItems((a) => a.map((o, j) => (j === i ? { ...o, x, y } : o)))} onRemove={(i) => { setItems((a) => a.filter((_, j) => j !== i)); setSel(null) }} />
        </div>
      </div>
      <div className="sc-panel">
        <div className="sc-row">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addText() } }} placeholder="Write on the photo or video…" maxLength={80} />
          <button type="button" className="sc-add" onClick={addText} disabled={!draft.trim()}>Aa Add</button>
        </div>
        <div className="sc-row">
          {COLORS.map((c) => <button key={c} type="button" aria-label={c} className={`sc-dot ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => { setColor(c); styleSelected({ color: c }) }} />)}
          {SIZES.map((s) => <button key={s.l} type="button" className={`sc-size ${size === s.v ? 'on' : ''}`} onClick={() => { setSize(s.v); styleSelected({ size: s.v }) }}>{s.l}</button>)}
        </div>
        <label className="story-reshare-opt"><input type="checkbox" checked={allowReshare} onChange={(e) => setAllowReshare(e.target.checked)} /> <span>Let people reshare this status</span></label>
        <input className="sc-caption" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Add a caption…" maxLength={200} />
      </div>
    </div>
  )
}
export default StoryMediaComposer
