import { useEffect, useRef, useState, useCallback } from 'react'

const FILTERS = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.5) contrast(1.08)' },
  { id: 'warm', label: 'Warm', css: 'sepia(.28) saturate(1.25) hue-rotate(-8deg)' },
  { id: 'cool', label: 'Cool', css: 'saturate(1.1) hue-rotate(12deg) brightness(1.03)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.1)' },
  { id: 'fade', label: 'Fade', css: 'contrast(.88) brightness(1.1) saturate(.85)' },
]
const CROPS = [{ id: 'free', label: 'Original', r: 0 }, { id: 'sq', label: '1:1', r: 1 }, { id: 'p45', label: '4:5', r: 4 / 5 }, { id: 'l169', label: '16:9', r: 16 / 9 }, { id: 'p916', label: '9:16', r: 9 / 16 }]
const COLORS = ['#ffffff', '#111111', '#ff4d6d', '#ffb703', '#2ee59d', '#3aa0ff', '#8b6fff']

/** Photo editor: crop, filters, draw, text. Gives back a new JPEG file at full quality. */
const PhotoEditor = ({ file, onDone, onCancel }) => {
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const imgRef = useRef(null)
  const drag = useRef(null)
  const [ready, setReady] = useState(false)
  const [tool, setTool] = useState('draw')
  const [color, setColor] = useState('#ff4d6d')
  const [size, setSize] = useState(6)
  const [filter, setFilter] = useState('none')
  const [crop, setCrop] = useState('free')
  const [strokes, setStrokes] = useState([])
  const [texts, setTexts] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => { imgRef.current = im; setReady(true) }
    im.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  const cropRect = useCallback(() => {
    const im = imgRef.current; if (!im) return { x: 0, y: 0, w: 1, h: 1 }
    const W = im.naturalWidth, H = im.naturalHeight, r = CROPS.find((c) => c.id === crop).r
    if (!r) return { x: 0, y: 0, w: W, h: H }
    let w = W, h = W / r
    if (h > H) { h = H; w = H * r }
    return { x: (W - w) / 2, y: (H - h) / 2, w, h }
  }, [crop])

  const paint = useCallback((cv, scale) => {
    const im = imgRef.current; if (!im) return
    const c = cropRect()
    cv.width = Math.round(c.w * scale); cv.height = Math.round(c.h * scale)
    const ctx = cv.getContext('2d')
    ctx.scale(scale, scale); ctx.translate(-c.x, -c.y)
    ctx.filter = FILTERS.find((f) => f.id === filter).css
    ctx.drawImage(im, 0, 0)
    ctx.filter = 'none'
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    strokes.forEach((s) => {
      ctx.strokeStyle = s.color; ctx.lineWidth = s.size; ctx.beginPath()
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1])
      ctx.stroke()
    })
    texts.forEach((t) => {
      ctx.font = `800 ${t.size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.lineWidth = t.size / 7; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(t.str, t.x, t.y)
      ctx.fillStyle = t.color; ctx.fillText(t.str, t.x, t.y)
    })
  }, [cropRect, filter, strokes, texts])

  const unit = () => { const im = imgRef.current; return im ? Math.max(im.naturalWidth, im.naturalHeight) / 900 : 1 } // keeps strokes/text a sensible size at any photo resolution

  useEffect(() => {
    if (!ready) return
    const cv = canvasRef.current, box = wrapRef.current.getBoundingClientRect(), c = cropRect()
    const scale = Math.min(box.width / c.w, box.height / c.h)
    paint(cv, scale)
    cv.style.width = `${c.w * scale}px`; cv.style.height = `${c.h * scale}px`
  }, [ready, paint, cropRect])

  const toImg = (e) => {
    const cv = canvasRef.current, r = cv.getBoundingClientRect(), c = cropRect()
    return [c.x + ((e.clientX - r.left) / r.width) * c.w, c.y + ((e.clientY - r.top) / r.height) * c.h]
  }
  const down = (e) => {
    if (!ready) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const p = toImg(e)
    if (tool === 'draw') { drag.current = { kind: 'draw' }; setStrokes((s) => [...s, { color, size: size * unit(), pts: [p] }]) }
    else if (tool === 'text') {
      const near = texts.map((t, i) => ({ i, d: Math.hypot(t.x - p[0], t.y - p[1]) })).sort((a, b) => a.d - b.d)[0]
      if (near && near.d < 70 * unit()) drag.current = { kind: 'move', i: near.i }
      else if (draft.trim()) { setTexts((t) => [...t, { str: draft.trim(), x: p[0], y: p[1], color, size: 46 * unit() }]); setDraft('') }
    }
  }
  const move = (e) => {
    const d = drag.current; if (!d) return
    const p = toImg(e)
    if (d.kind === 'draw') setStrokes((s) => { const n = s.slice(); const last = { ...n[n.length - 1] }; last.pts = [...last.pts, p]; n[n.length - 1] = last; return n })
    else setTexts((t) => t.map((x, i) => (i === d.i ? { ...x, x: p[0], y: p[1] } : x)))
  }
  const up = () => { drag.current = null }

  const save = () => {
    setBusy(true)
    const cv = document.createElement('canvas'), c = cropRect()
    paint(cv, Math.min(1, 4096 / Math.max(c.w, c.h)))
    cv.toBlob((b) => { if (!b) { setBusy(false); return } onDone(new File([b], file.name.replace(/\.\w+$/, '') + '-edited.jpg', { type: 'image/jpeg' })) }, 'image/jpeg', 0.95)
  }
  const undo = () => { if (tool === 'text' && texts.length) setTexts((t) => t.slice(0, -1)); else setStrokes((s) => s.slice(0, -1)) }

  return (
    <div className="photo-editor" onClick={(e) => e.stopPropagation()}>
      <div className="pe-top">
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="button" onClick={undo} disabled={!strokes.length && !texts.length}>↶ Undo</button>
        <button type="button" className="pe-done" onClick={save} disabled={busy || !ready}>{busy ? 'Saving…' : 'Done'}</button>
      </div>
      <div className="pe-stage" ref={wrapRef}>
        <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none' }} />
      </div>
      <div className="pe-panel">
        {(tool === 'draw' || tool === 'text') && (
          <div className="pe-row">
            {COLORS.map((c) => <button key={c} type="button" aria-label={c} className={`pe-dot ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
            {tool === 'draw' && <input type="range" min="2" max="22" value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Brush size" />}
          </div>
        )}
        {tool === 'text' && (
          <div className="pe-row"><input className="pe-text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type, then tap the photo to place it. Drag to move." maxLength={60} /></div>
        )}
        {tool === 'crop' && <div className="pe-row">{CROPS.map((c) => <button key={c.id} type="button" className={`pe-chip ${crop === c.id ? 'on' : ''}`} onClick={() => setCrop(c.id)}>{c.label}</button>)}</div>}
        {tool === 'filter' && <div className="pe-row">{FILTERS.map((f) => <button key={f.id} type="button" className={`pe-chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)}>{f.label}</button>)}</div>}
        <div className="pe-tabs">
          {[['draw', '✏️ Draw'], ['text', '🅣 Text'], ['crop', '⛶ Crop'], ['filter', '✨ Filters']].map(([id, l]) => <button key={id} type="button" className={tool === id ? 'on' : ''} onClick={() => setTool(id)}>{l}</button>)}
        </div>
      </div>
    </div>
  )
}
export default PhotoEditor
