import { useEffect, useLayoutEffect, useState } from 'react'

// A friendly walkthrough: dims the screen, lights up one part of the app at a time and explains it.
const STEPS = [
  { sel: '.app-title', title: 'Welcome to Amiko 👋', text: 'Quick tour: 30 seconds. You can skip any time and replay it from Settings → App and updates.' },
  { sel: '.filter-chips', title: 'Find chats fast', text: 'Switch between All, Unread, Groups and Archived. Long-press a chat to archive it.' },
  { sel: '.orbs', title: 'Your people', text: 'Round faces up here are the people you talk to most. A glowing ring means they posted a new status. Tap to watch it.' },
  { sel: '.conv-item', title: 'Your chats', text: 'Tap a chat to open it. 🔕 means muted, and the purple badge counts new messages.' },
  { sel: '.fab', title: 'Start a chat', text: 'Tap here to message someone new or make a group.' },
  { sel: '.sidebar-bottom-nav', title: 'Get around', text: 'Chats, Updates (statuses), Explore (public rooms and new people) and You (settings, profile).' },
  { sel: '.app-actions', title: 'Search and menu', text: 'Search your chats, make a group, change how the app looks, or open settings.' },
  { sel: null, title: 'Inside a chat', text: 'Tap ＋ to send photos, videos, voice notes, plans, a Safe walk, or schedule a message. Tap 📞 or 📹 to call. Swipe through stickers and emoji with the two buttons next to the text box.' },
  { sel: null, title: "You're all set ✨", text: 'Try Lyra at the top of your chats whenever you need an idea or a reply.' },
]

const Tour = ({ onClose }) => {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)
  const step = STEPS[i]

  const measure = () => {
    const el = step.sel ? document.querySelector(step.sel) : null
    if (!el) { setRect(null); return }
    el.scrollIntoView?.({ block: 'nearest' })
    const r = el.getBoundingClientRect()
    setRect(r.width && r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null)
  }
  useLayoutEffect(() => { measure() }, [i])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [i])

  const finish = () => { try { localStorage.setItem('teenz_tour_done', '1') } catch { /* ignore */ } onClose() }
  const next = () => (i >= STEPS.length - 1 ? finish() : setI(i + 1))
  const pad = 8
  const below = rect ? rect.y + rect.h / 2 < window.innerHeight / 2 : false
  const style = rect
    ? { top: below ? Math.min(window.innerHeight - 220, rect.y + rect.h + pad + 12) : undefined, bottom: below ? undefined : Math.max(12, window.innerHeight - rect.y + pad + 12) }
    : { top: '50%', transform: 'translateY(-50%)' }

  return (
    <div className="tour" role="dialog" aria-label="App tour">
      {rect
        ? <div className="tour-spot" style={{ left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2 }} />
        : <div className="tour-dim" />}
      <div className="tour-card" style={style}>
        <b>{step.title}</b>
        <p>{step.text}</p>
        <div className="tour-foot">
          <span className="tour-dots">{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</span>
          <span>
            {i < STEPS.length - 1 && <button type="button" className="tour-skip" onClick={finish}>Skip</button>}
            <button type="button" className="tour-next" onClick={next}>{i >= STEPS.length - 1 ? 'Done' : 'Next'}</button>
          </span>
        </div>
      </div>
    </div>
  )
}

export default Tour
