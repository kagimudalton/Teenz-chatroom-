import { useEffect, useRef, useState } from 'react'

/** Text written on top of a photo/video status. Positions are % of the frame, sizes are % of its width, so it looks the same on every phone. */
const StoryOverlays = ({ items = [], editable = false, selected = null, onSelect, onMove, onRemove }) => {
  const ref = useRef(null)
  const drag = useRef(null)
  const [w, setW] = useState(360)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const set = () => setW(el.offsetWidth || 360)
    set()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  if (!items.length && !editable) return null

  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [Math.max(2, Math.min(98, ((e.clientX - r.left) / r.width) * 100)), Math.max(2, Math.min(98, ((e.clientY - r.top) / r.height) * 100))] }
  return (
    <div ref={ref} className="story-overlays" style={{ pointerEvents: editable ? 'auto' : 'none' }}
      onPointerMove={(e) => { if (editable && drag.current != null) { const [x, y] = pos(e); onMove?.(drag.current, x, y) } }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      {items.map((o, i) => (
        <div key={i} className={`story-overlay ${editable && selected === i ? 'sel' : ''}`}
          style={{ left: `${o.x}%`, top: `${o.y}%`, color: o.color, fontSize: (w * o.size) / 100, pointerEvents: editable ? 'auto' : 'none', touchAction: 'none' }}
          onPointerDown={editable ? (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = i; onSelect?.(i) } : undefined}>
          {o.str}
          {editable && selected === i && <button type="button" className="story-overlay-x" onPointerDown={(e) => e.stopPropagation()} onClick={() => onRemove?.(i)}>✕</button>}
        </div>
      ))}
    </div>
  )
}
export default StoryOverlays
