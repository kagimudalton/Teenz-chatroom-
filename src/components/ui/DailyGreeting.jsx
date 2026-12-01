import { useEffect, useState } from 'react'
import { getGreeting, isGreetingEnabled } from '../../services/holidayService.js'

const speak = (text) => {
  try {
    if (!('speechSynthesis' in window)) return
    const u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s,.!?'-]/gu, ''))
    u.rate = 0.95; u.pitch = 1.1
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u)
  } catch { /* ignore */ }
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
    </div>
  )
}

export default DailyGreeting
