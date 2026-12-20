import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { askAmikoAI, loadAiChat, saveAiChat, clearAiChat } from '../../services/aiService.js'
import ChatShell, { Bubble, Typing, withDays } from './ChatShell.jsx'
import Ico from '../ui/Ico.jsx'
import toast from 'react-hot-toast'

const IDEAS = ['Help me reply to a message', 'Give me a fun plan for the weekend', 'Explain something for school', 'Tell me a joke']
const HELLO = { role: 'assistant', content: "Hey, I'm Lyra ✨ Ask me for replies, plans, homework help or a joke. I'm an AI, I can make mistakes, and I never see your private chats.", t: 0 }

const MODES = [['chill', '😎 Chill'], ['study', '📚 Study'], ['reply', '💬 Reply help'], ['plan', '🗓️ Plan']]
const modeKey = 'amiko_lyra_mode'

const Lyra = ({ onClose, seed }) => {
  const { user, userProfile } = useAuth()
  const [mode, setMode] = useState(() => { try { return localStorage.getItem(modeKey) || 'chill' } catch { return 'chill' } })
  const pickMode = (m) => { setMode(m); try { localStorage.setItem(modeKey, m) } catch { /* ignore */ } }
  const myName = String(userProfile?.username || user?.displayName || '').split(' ')[0]
  const seeded = useRef(false)
  const [list, setList] = useState(() => loadAiChat(user.uid))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const endRef = useRef(null)
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [list, busy, note])

  const send = async (t, base) => {
    const content = (t ?? text).trim()
    if (!content || busy) return
    const next = [...(base || list), { role: 'user', content, t: Date.now() }]
    setList(next); setText(''); setBusy(true); setNote('')
    try {
      const { reply } = await askAmikoAI(next.map(({ role, content }) => ({ role, content })), { mode, name: myName })
      const done = [...next, { role: 'assistant', content: reply, t: Date.now() }]
      setList(done); saveAiChat(user.uid, done)
    } catch (e) {
      setList(next)
      setNote(e.message === 'off' ? 'Lyra is not switched on yet. The app owner still needs to add a free AI key.' : e.message === 'busy' ? 'Lyra is very busy right now. Try again in a minute 💜' : e.message === 'limit' ? "You've used today's Lyra messages. Come back tomorrow 💜" : (e.message && e.message !== 'Failed to fetch' ? `Lyra hit a problem: ${e.message}` : 'Could not reach Lyra. Check your connection and try again.'))
    } finally { setBusy(false) }
  }

  // opened from "Ask Lyra" on a message: starts with that message already in the chat
  useEffect(() => {
    if (!seed?.prompt || seeded.current) return
    seeded.current = true
    if (seed.mode) pickMode(seed.mode)
    send(seed.prompt)
  }, [])

  const regenerate = () => {
    const lastUser = [...list].reverse().find((m) => m.role === 'user')
    if (!lastUser || busy) return
    const idx = list.lastIndexOf(lastUser)
    send(lastUser.content, list.slice(0, idx))
  }
  const copy = async (c) => { try { await navigator.clipboard.writeText(c); toast.success('Copied') } catch { toast.error('Could not copy') } }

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
          <div className="hub-chips lyra-modes">{MODES.map(([k, l]) => <button key={k} type="button" className={mode === k ? 'on' : ''} onClick={() => pickMode(k)}>{l}</button>)}</div>
          {list.length === 0 && <div className="hub-chips">{IDEAS.map((i) => <button key={i} type="button" onClick={() => send(i)}>{i}</button>)}</div>}
          <form className="msg-input-bar" onSubmit={(e) => { e.preventDefault(); send() }}>
            <input className="msg-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message Lyra…" maxLength={1000} />
            <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} disabled={!text.trim() || busy} aria-label="Send"><Ico name="send" size={20} /></button>
          </form>
        </>
      )}
    >
      {withDays([HELLO, ...list].map((m, i) => (i === 0 && !list[0] ? { ...m, t: Date.now() } : i === 0 ? { ...m, t: list[0].t } : m)), (m, i) => (
        <Bubble key={i} mine={m.role === 'user'} t={m.t}>
          <span className="ai-text">{m.content}</span>
          {m.role === 'assistant' && m !== HELLO && !(i === 0) && (
            <span className="lyra-acts"><button type="button" onClick={() => copy(m.content)}>📋 Copy</button>{i === list.length && !busy && <button type="button" onClick={regenerate}>🔄 Again</button>}</span>
          )}
        </Bubble>
      ))}
      {busy && <Typing />}
      {note && <div className="ai-note">{note}</div>}
    </ChatShell>
  )
}

export default Lyra
