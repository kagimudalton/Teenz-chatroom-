import Ico from '../ui/Ico.jsx'
import MessageTicks from '../ui/MessageTicks.jsx'

/** A normal-looking chat screen (same header, bubbles and text box as a real chat) for the built-in assistants. */
export const fmtClock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const dayLabel = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

export const Bubble = ({ mine, t, wide, children }) => (
  <div className={`msg-bubble-wrap ${mine ? 'mine' : 'theirs'} ${wide ? 'wide' : ''}`}>
    <div className={`msg-bubble ${mine ? 'mine' : 'theirs'} text`}>
      {children}
      <div className="msg-meta">
        {t ? <span className="msg-time">{fmtClock(t)}</span> : null}
        {mine && <span className="msg-status read"><MessageTicks status="read" /></span>}
      </div>
    </div>
  </div>
)

export const Typing = () => (
  <div className="msg-bubble-wrap theirs"><div className="msg-bubble theirs text"><span className="typing-dots big"><i /><i /><i /></span></div></div>
)

/** Inserts a date separator whenever the day changes. */
export const withDays = (list, render) => {
  const out = []
  let last = ''
  list.forEach((m, i) => {
    const d = m.t ? dayLabel(m.t) : ''
    if (d && d !== last) { out.push(<div key={`d${i}`} className="date-separator"><span>{d}</span></div>); last = d }
    out.push(render(m, i))
  })
  return out
}

const ChatShell = ({ avatar, title, status, onBack, actions, children, footer, overlay, scrollRef, className = '' }) => (
  <div className={`chat-shell message-area ${className}`} onClick={(e) => e.stopPropagation()}>
    <div className="msg-header">
      <button type="button" className="hb hb-back" onClick={onBack} aria-label="Back"><Ico name="back" size={26} /></button>
      <div className="msg-header-user">
        {avatar}
        <div>
          <div className="msg-header-name">{title}</div>
          <div className="msg-header-status online">{status}</div>
        </div>
      </div>
      <div className="msg-header-actions">{actions}</div>
    </div>
    <div className="messages-container">
      {children}
      <div ref={scrollRef} />
    </div>
    {footer}
    {overlay}
  </div>
)

export default ChatShell
