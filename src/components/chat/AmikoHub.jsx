import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { checkAnnouncer, sendAnnouncement, setRoomPhoto, adminReports, adminResolveReport, adminFind, adminBan, adminUnban, adminMute, adminUnmute, adminStats } from '../../services/announceService.js'
import { uploadToCloudinary } from '../../services/cloudinaryService.js'
import { CURRENT_BUILD } from '../../services/updateService.js'
import { apiBase } from '../../utils/apiBase.js'
import AnnounceBox from './AnnounceBox.jsx'
import ChatShell, { Bubble, Typing, withDays } from './ChatShell.jsx'
import Ico from '../ui/Ico.jsx'

const CHIPS = [['stats', '📊 Stats'], ['reports', '🚩 Reports'], ['users', '👥 Users'], ['health', '🩺 Health'], ['rooms', '🖼️ Rooms'], ['post', '📣 Post'], ['tour', '🧭 Tour'], ['help', '❓ Help']]

const ago = (ms) => { if (!ms) return '—'; const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `${m}m ago` : m < 2880 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago` }

const ping = async (path) => {
  try {
    const r = await fetch(`${apiBase()}${path}`)
    return { ok: r.ok, data: await r.json().catch(() => ({})) }
  } catch { return { ok: false, data: {} } }
}

/** Developer-only: one chat-style place for announcements, user counts, room pictures and health checks. */
const AmikoHub = ({ onClose }) => {
  const [list, setList] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem('amiko_hub_chat') || '[]'); if (saved.length) return saved } catch { /* ignore */ }
    return [{ from: 'hub', t: Date.now(), text: "Hey boss 👋 This is your Amiko Hub. Tap a shortcut below or type: stats, reports, find, ban, mute, announce, status, health, rooms, post. Type help for the full list." }]
  })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  const endRef = useRef(null)
  const fileRef = useRef(null)
  const roomRef = useRef(null)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [list, busy])
  const say = (m) => setList((l) => [...l, { t: Date.now(), ...m }])
  useEffect(() => { try { localStorage.setItem('amiko_hub_chat', JSON.stringify(list.filter((m) => m.text && !m.rooms && !m.reports && !m.stats && !m.health).slice(-40))) } catch { /* ignore */ } }, [list])

  const run = async (raw) => {
    const input = raw.trim()
    if (!input || busy) return
    say({ from: 'me', text: input })
    setText('')
    const [cmd, ...rest] = input.split(/\s+/)
    const arg = rest.join(' ').trim()
    const c = cmd.toLowerCase()

    if (pending) {
      const p = pending
      setPending(null)
      if (/^(y|yes|send|ok|go|confirm)$/i.test(input)) {
        setBusy(true)
        try { say({ from: 'hub', text: await p.fn() }) } catch (e) { say({ from: 'hub', text: `❌ ${e.message}` }) } finally { setBusy(false) }
      } else say({ from: 'hub', text: 'Cancelled. Nothing was done.' })
      return
    }

    setBusy(true)
    try {
      if (c === 'help') say({ from: 'hub', text: 'Commands:\n• stats – users, signups, messages, statuses, Lyra use\n• reports – open reports with Ban / Mute / Dismiss buttons\n• find <name> – look up a person\n• ban / unban <name> [reason]\n• mute <name> [hours] / unmute <name>\n• users – how many people can get your messages\n• health – check Vercel, Firebase, AI, calls\n• rooms – set pictures of public rooms\n• post – full post composer (photo, video, voice)\n• announce <text> – message everyone\n• status <text> – post an Amiko Team status\n• tour – replay the app tour\n• build – app build number' })
      else if (c === 'users') { const r = await checkAnnouncer(); say({ from: 'hub', text: `👥 ${r.users ?? '?'} people would receive an announcement right now.` }) }
      else if (c === 'build') say({ from: 'hub', text: `📦 Build ${CURRENT_BUILD}` })
      else if (c === 'tour') { onClose(); setTimeout(() => window.dispatchEvent(new Event('amiko:tour')), 250) }
      else if (c === 'post') say({ from: 'hub', node: 'post' })
      else if (c === 'announce' || c === 'status') {
        if (!arg) say({ from: 'hub', text: `Add your text, like: ${c} Server update tonight at 9` })
        else { const n = (await checkAnnouncer()).users; const mode = c === 'status' ? 'status' : 'message'; setPending({ fn: async () => { await sendAnnouncement({ text: arg.slice(0, 1000), mode }); return mode === 'status' ? '✅ Posted as an Amiko Team status.' : '✅ Sent to everyone as Amiko Team.' } }); say({ from: 'hub', text: `Ready to ${mode === 'status' ? 'post this as a status' : `send this to ${n} people`}:\n\n“${arg.slice(0, 300)}”\n\nType yes to send, anything else to cancel.` }) }
      } else if (c === 'rooms') {
        const snap = await getDocs(query(collection(db, 'groups'), where('creatorId', '==', 'teenz'), where('isPublic', '==', true)))
        const rooms = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        say(rooms.length ? { from: 'hub', text: 'Public rooms. Tap one to set its picture:', rooms } : { from: 'hub', text: 'No public rooms found.' })
      } else if (c === 'health') {
        const [a, p, ai] = await Promise.all([ping('/api/announce'), ping('/api/push'), ping('/api/ai')])
        const yes = (v) => (v ? '✅' : '❌')
        const turn = !!(import.meta.env.VITE_TURN_API_URL || import.meta.env.VITE_TURN_HOST)
        say({ from: 'hub', health: [
          [a.ok && a.data.hasServiceAccount, 'Announce + Firebase key', ''],
          [p.ok && p.data.ok && p.data.firestore === 'ok' && p.data.auth === 'ok', 'Push', p.data.problem || `Firestore ${p.data.firestore || '—'} · Auth ${p.data.auth || '—'}`],
          [!!ai.data.configured, 'Lyra AI key', ai.data.configured ? 'set' : 'missing: add GROQ_API_KEY'],
          [turn, 'Calls relay (TURN)', turn ? 'in this build' : 'missing in this build'],
          [true, `Build ${CURRENT_BUILD}`, ''],
        ] })
      } else if (c === 'stats') {
        const r = await adminStats(); const n = (v) => (v == null ? 'n/a' : v)
        say({ from: 'hub', stats: [['👥', 'People', n(r.users)], ['🟢', 'Online now', n(r.online)], ['🆕', 'Joined today', n(r.newToday)], ['📅', 'This week', n(r.newWeek)], ['💬', 'Messages 24h', n(r.messages24h)], ['⭕', 'Statuses 24h', n(r.statuses24h)], ['✨', 'Lyra today', n(r.aiToday)], ['🚩', 'Open reports', n(r.pendingReports)], ['🚫', 'Banned', n(r.banned)]], note: r.messages24hErr ? `Messages count needs setup: ${r.messages24hErr}` : '' })
      } else if (c === 'reports') {
        const { items } = await adminReports()
        say(items.length ? { from: 'hub', text: `🚩 ${items.length} open report${items.length > 1 ? 's' : ''}:`, reports: items } : { from: 'hub', text: '🎉 No open reports.' })
      } else if (c === 'find') {
        if (!arg) say({ from: 'hub', text: 'Usage: find <username or email>' })
        else { const r = await adminFind(arg); say({ from: 'hub', text: `👤 ${r.user.username}\nJoined: ${ago(r.user.createdAt)}\nLast seen: ${ago(r.user.lastSeen)}\n${r.banned ? '🚫 Banned' : r.mutedUntil > Date.now() ? `🔇 Muted until ${new Date(r.mutedUntil).toLocaleString()}` : '✅ In good standing'}` }) }
      } else if (c === 'ban' || c === 'mute') {
        const last = rest[rest.length - 1] || ''
        const hasHours = c === 'mute' && /^\d+$/.test(last)
        const hours = hasHours ? Number(last) : 24
        const name = c === 'ban' ? rest[0] : (hasHours ? rest.slice(0, -1).join(' ') : arg)
        const reason = c === 'ban' ? rest.slice(1).join(' ') : ''
        if (!name) say({ from: 'hub', text: c === 'ban' ? 'Usage: ban <username> [reason]' : 'Usage: mute <username> [hours]' })
        else {
          const r = await adminFind(name)
          setPending({ fn: async () => { if (c === 'ban') await adminBan(null, reason, r.user.uid); else await adminMute(null, hours, r.user.uid); return c === 'ban' ? `🚫 ${r.user.username} is banned and signed out.` : `🔇 ${r.user.username} is muted for ${hours}h.` } })
          say({ from: 'hub', text: c === 'ban' ? `Ban ${r.user.username}? They will be signed out and can't log in.${reason ? `\nReason: ${reason}` : ''}\n\nType yes to confirm.` : `Mute ${r.user.username} for ${hours}h? They can read but not send messages.\n\nType yes to confirm.` })
        }
      } else if (c === 'unban' || c === 'unmute') {
        if (!arg) say({ from: 'hub', text: `Usage: ${c} <username>` })
        else { const r = await adminFind(arg); if (c === 'unban') await adminUnban(null, r.user.uid); else await adminUnmute(null, r.user.uid); say({ from: 'hub', text: `✅ ${r.user.username} is ${c === 'unban' ? 'unbanned' : 'unmuted'}.` }) }
      } else say({ from: 'hub', text: "I don't know that one. Type help to see what I can do." })
    } catch (e) { say({ from: 'hub', text: `❌ ${e.message}` }) } finally { setBusy(false) }
  }

  const reportAct = async (r, kind) => {
    setBusy(true)
    try {
      if (kind === 'ban') { await adminBan(null, `Report: ${r.reason}`, r.reportedId); await adminResolveReport(r.id, 'actioned'); say({ from: 'hub', text: `🚫 ${r.reported} banned.` }) }
      else if (kind === 'mute') { await adminMute(null, 24, r.reportedId); await adminResolveReport(r.id, 'actioned'); say({ from: 'hub', text: `🔇 ${r.reported} muted for 24h.` }) }
      else { await adminResolveReport(r.id, 'dismissed'); say({ from: 'hub', text: `Dismissed the report on ${r.reported}.` }) }
      setList((l) => l.map((m) => (m.reports ? { ...m, reports: m.reports.filter((x) => x.id !== r.id) } : m)))
    } catch (e) { say({ from: 'hub', text: `❌ ${e.message}` }) } finally { setBusy(false) }
  }

  const pickRoomPicture = (room) => { roomRef.current = room; fileRef.current?.click() }
  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    const room = roomRef.current
    if (!f || !room) return
    setBusy(true)
    try {
      const url = await uploadToCloudinary(f, 'image')
      await setRoomPhoto(room.id, url)
      say({ from: 'hub', text: `✅ Picture updated for ${room.name}` })
      toast.success('Room picture updated')
    } catch (err) { say({ from: 'hub', text: `❌ ${err.message}` }) } finally { setBusy(false) }
  }

  return (
    <ChatShell
      onBack={onClose}
      scrollRef={endRef}
      className="hub-chat"
      avatar={<span className="ai-orb hub-orb sm">A</span>}
      title={<>Amiko Hub <span className="ai-tag dev">DEV</span></>}
      status={busy ? <>working<span className="typing-dots"><i /><i /><i /></span></> : `build ${CURRENT_BUILD}`}
      actions={<button type="button" className="hb" title="Clear chat" aria-label="Clear chat" onClick={() => { try { localStorage.removeItem('amiko_hub_chat') } catch { /* ignore */ } setList([{ from: 'hub', t: Date.now(), text: 'Chat cleared. Type help any time.' }]) }}><Ico name="close" size={20} /></button>}
      footer={(
        <>
          <div className="hub-chips">{CHIPS.map(([k, l]) => <button key={k} type="button" onClick={() => run(k)}>{l}</button>)}</div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
          <form className="msg-input-bar" onSubmit={(e) => { e.preventDefault(); run(text) }}>
            <input className="msg-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={pending ? 'Type yes to confirm…' : 'Type a command…'} maxLength={1100} />
            <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} disabled={!text.trim() || busy} aria-label="Send"><Ico name="send" size={20} /></button>
          </form>
        </>
      )}
    >
      {withDays(list, (m, i) => (
        <Bubble key={i} mine={m.from === 'me'} t={m.t} wide={!!(m.node || m.stats || m.reports || m.rooms || m.health)}>
          {m.text ? <span className="ai-text">{m.text}</span> : null}
          {m.stats && <div className="hub-stats">{m.stats.map(([ic, l, v]) => <div key={l}><b>{v}</b><span>{ic} {l}</span></div>)}</div>}
          {m.note ? <small className="hub-note">{m.note}</small> : null}
          {m.health && <div className="hub-health">{m.health.map(([ok, l, d]) => <div key={l} className={ok ? 'ok' : 'bad'}><i>{ok ? '✓' : '✕'}</i><span><b>{l}</b>{d ? <small>{d}</small> : null}</span></div>)}</div>}
          {m.node === 'post' && <AnnounceBox />}
          {m.reports && m.reports.map((r) => (
            <div key={r.id} className="hub-report">
              <b>{r.reported}</b> <small>reported by {r.reporter} · {ago(r.at)}</small>
              <div>{r.reason}{r.snippet ? <i>“{r.snippet}”</i> : null}</div>
              <span><button type="button" onClick={() => reportAct(r, 'mute')}>🔇 Mute 24h</button><button type="button" onClick={() => reportAct(r, 'ban')}>🚫 Ban</button><button type="button" onClick={() => reportAct(r, 'dismiss')}>Dismiss</button></span>
            </div>
          ))}
          {m.rooms && <div className="hub-rooms">{m.rooms.map((r) => <button key={r.id} type="button" onClick={() => pickRoomPicture(r)}>{r.photoURL ? <img src={r.photoURL} alt="" /> : <span>🖼️</span>}{r.name}</button>)}</div>}
        </Bubble>
      ))}
      {busy && <Typing />}
    </ChatShell>
  )
}

export default AmikoHub
