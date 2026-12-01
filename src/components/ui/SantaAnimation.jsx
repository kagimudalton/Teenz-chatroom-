import { useEffect, useState } from 'react'

const GIFTS = Array.from({ length: 9 }, (_, i) => 6 + i * 10.5) // % across the screen where gifts are dropped
const CYCLE = 14 // seconds for one sleigh flight

const inSeason = () => {
  const n = new Date()
  return n.getMonth() === 11 && n.getDate() >= 1 && n.getDate() <= 26
}

/** Father Christmas flies from the top of the screen down to the rooftops, dropping gifts on the houses. */
const SantaAnimation = () => {
  const [playing, setPlaying] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    const start = () => { setRun((r) => r + 1); setPlaying(true) }
    let seen = false
    try { seen = sessionStorage.getItem('teenz_santa_seen') === '1' } catch { /* ignore */ }
    if (inSeason() && !seen) {
      try { sessionStorage.setItem('teenz_santa_seen', '1') } catch { /* ignore */ }
      const t = setTimeout(start, 2500)
      window.addEventListener('teenz-preview-santa', start)
      return () => { clearTimeout(t); window.removeEventListener('teenz-preview-santa', start) }
    }
    window.addEventListener('teenz-preview-santa', start)
    return () => window.removeEventListener('teenz-preview-santa', start)
  }, [])

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setPlaying(false), CYCLE * 2 * 1000 + 800)
    return () => clearTimeout(t)
  }, [playing, run])

  if (!playing) return null
  return (
    <div className="santa-overlay" key={run} aria-hidden="true" onClick={() => setPlaying(false)}>
      <div className="santa-houses">{['🏠', '🏡', '🏘️', '🏠', '🏡', '🏠', '🏘️', '🏡', '🏠', '🏡'].map((h, i) => <span key={i}>{h}</span>)}</div>
      <div className="santa-sleigh">
        <span className="santa-deer">🦌🦌</span><span className="santa-main">🛷</span><span className="santa-man">🎅</span>
        <span className="santa-trail">✨</span>
      </div>
      {GIFTS.map((left, i) => {
        const f = (left + 30) / 140 // how far along the flight the sleigh is above this house
        const t0 = 6 + 56 * f
        return (
          <span key={i} className="santa-gift" style={{ left: `${left}%`, '--t0': `${t0}%`, animationDelay: `${(f * CYCLE).toFixed(2)}s` }}>🎁</span>
        )
      })}
    </div>
  )
}

export default SantaAnimation
