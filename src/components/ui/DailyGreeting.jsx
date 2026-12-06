import { useEffect, useState } from 'react'
import { getGreeting, isGreetingEnabled } from '../../services/holidayService.js'
import { getNativePlugin, isNativeApp } from '../../utils/platform.js'

/** Speaks a phrase. Waits for the phone's voices to load first (Android loads them late). Returns false if there is no voice engine. */
export const speak = async (text) => {
  // Android app: use the phone's own voice engine
  if (isNativeApp()) {
    try {
      const P = getNativePlugin('Speak')
      if (P) { await P.speak({ text: text.replace(/[^\p{L}\p{N}\s,.!?'-]/gu, '') }); return true }
    } catch { /* fall back to the web voice below */ }
  }
  try {
    const synth = window.speechSynthesis
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false
    const clean = text.replace(/[^\p{L}\p{N}\s,.!?'-]/gu, '')
    let done = false
    const go = () => {
      if (done) return
      done = true
      const u = new SpeechSynthesisUtterance(clean)
      const voices = synth.getVoices()
      const v = voices.find((x) => /^en[-_]/i.test(x.lang)) || voices[0]
      if (v) { u.voice = v; u.lang = v.lang } else u.lang = 'en-US'
      u.rate = 0.95; u.pitch = 1.1; u.volume = 1
      synth.cancel(); synth.resume?.(); synth.speak(u)
    }
    if (synth.getVoices().length) go()
    else { synth.onvoiceschanged = go; setTimeout(go, 700) }
    return true
  } catch { return false }
}

/** Once per day: shows (and speaks) a greeting for holidays, weekends, new weeks and new months. */
const DailyGreeting = () => {
  const [g] = useState(() => (isGreetingEnabled() ? getGreeting() : null))
  const [visible, setVisible] = useState(!!g)

  useEffect(() => {
    if (!g) return
    let spoke = false
    const go = () => { if (spoke) return; spoke = true; speak(g.speech); window.removeEventListener('pointerdown', go) }
    window.addEventListener('pointerdown', go, { once: true })
    const t = setTimeout(() => setVisible(false), 9000)
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', go) }
  }, [g])

  if (!g || !visible) return null
  return (
    <div className="daily-greeting" onClick={() => setVisible(false)}>
      <span className="daily-greeting-emoji">{g.emoji}</span>
      <span>{g.text}</span>
      <button type="button" aria-label="Play greeting" onClick={(e) => { e.stopPropagation(); speak(g.speech) }} style={{ marginLeft: 10, background: 'none', fontSize: '1.2rem' }}>🔊</button>
    </div>
  )
}

export default DailyGreeting
