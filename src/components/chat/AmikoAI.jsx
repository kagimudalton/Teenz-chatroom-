import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { askAmikoAI, loadAiChat, saveAiChat, clearAiChat } from '../../services/aiService.js'
import ChatShell, { Bubble, Typing, withDays } from './ChatShell.jsx'
import Ico from '../ui/Ico.jsx'

const IDEAS = ['Help me reply to a message', 'Give me a fun plan for the weekend', 'Explain something for school', 'Tell me a joke']
const HELLO = { role: 'assistant', content: "Hey, I'm Lyra ✨ Ask me for replies, plans, homework help or a joke. I'm an AI, I can make mistakes, and I never see your private chats.", t: 0 }

const Lyra = ({ onClose }) => {
  const { user } = useAuth()
  const [list, setList] = useState(() => loadAiChat(user.uid))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const endRef = useRef(null)
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [list, busy, note])

  const send = async (t) => {
    const content = (t ?? text).trim()
    if (!content || busy) return
    const next = [...list, { role: 'user', content, t: Date.now() }]
    setList(next); setText(''); setBusy(true); setNote('')
    try {
      const { reply } = await askAmikoAI(next.map(({ role, content }) => ({ role, content })))
      const done = [...next, { role: 'assistant', content: reply, t: Date.now() }]
      setList(done); saveAiChat(user.uid, done)
    } catch (e) {
      setList(next)
      setNote(e.message === 'off' ? 'Lyra is not switched on yet. The app owner still needs to add a free AI key.' : e.message === 'busy' ? 'Lyra is very busy right now. Try again in a minute 💜' : e.message === 'limit' ? "You've used today's Lyra messages. Come back tomorrow 💜" : 'Could not reach Lyra. Check your connection and try again.')
    } finally { setBusy(false) }
  }

  return (
    <ChatShell
      onBack={onClose}
      scrollRef={endRef}
      className="lyra-chat"
      avatar={<span className="ai-orb sm">✨</span>}
      title={<>Lyra <span className="ai-tag">AI</span></>}
      status={busy ? <>typing<span className="typing-dots"><i /><i /><i /></span></> : 'always here'}
      actions={list.length > 0 ? <button type="button" className="hb" title="Clear chat" aria-label="Clear chat" onClick={() => { clearAiChat(user.uid); setList([]); setNote('') }}><Ico name="close" size={20} /></button> : null}
      footer={(
        <>
          {list.length === 0 && <div className="hub-chips">{IDEAS.map((i) => <button key={i} type="button" onClick={() => send(i)}>{i}</button>)}</div>}
          <form className="msg-input-bar" onSubmit={(e) => { e.preventDefault(); send() }}>
            <input className="msg-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message Lyra…" maxLength={1000} />
            <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} disabled={!text.trim() || busy} aria-label="Send"><Ico name="send" size={20} /></button>
          </form>
        </>
      )}
    >
      {withDays([HELLO, ...list].map((m, i) => (i === 0 && !list[0] ? { ...m, t: Date.now() } : i === 0 ? { ...m, t: list[0].t } : m)), (m, i) => (
        <Bubble key={i} mine={m.role === 'user'} t={m.t}><span className="ai-text">{m.content}</span></Bubble>
      ))}
      {busy && <Typing />}
      {note && <div className="ai-note">{note}</div>}
    </ChatShell>
  )
}

export default Lyra
