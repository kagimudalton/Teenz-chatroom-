import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { checkAnnouncer, sendAnnouncement, setRoomPhoto, adminReports, adminResolveReport, adminFind, adminBan, adminUnban, adminMute, adminUnmute, adminStats, adminCleanup } from '../../services/announceService.js'
import { uploadToCloudinary } from '../../services/cloudinaryService.js'
import { CURRENT_BUILD } from '../../services/updateService.js'
import { getIceConfig, turnStatus } from '../../services/callService.js'
import { apiBase } from '../../utils/apiBase.js'
import { setRowShown } from '../../services/rowPrefs.js'
import AnnounceBox from './AnnounceBox.jsx'
import ChatShell, { Bubble, Typing, withDays, fmtClock } from './ChatShell.jsx'
import Ico from '../ui/Ico.jsx'

const LOG = 'amiko_hub_log'
const MENU = [
  ['stats', '📊', 'Stats'], ['reports', '🚩', 'Reports'], ['people', '👥', 'People'],
  ['find', '🔎', 'Find person'], ['post', '📣', 'Post as Team'], ['rooms', '🖼️', 'Room pictures'],
  ['health', '🩺', 'Health check'], ['clean', '🧹', 'Clean ghosts'], ['tour', '🧭', 'App tour'], ['build', '📦', 'Build'],
]

const ago = (ms) => { if (!ms) return '—'; const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `${m}m ago` : m < 2880 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago` }
const ping = async (path) => {
  try { const r = await fetch(`${apiBase()}${path}`); return { ok: r.ok, data: await r.json().catch(() => ({})) } } catch { return { ok: false, data: {} } }
}
const loadLog = () => { try { return JSON.parse(localStorage.getItem(LOG) || '[]') } catch { return [] } }

/** Developer-only tools laid out like a normal chat: pick an option from the + menu, results arrive as messages. */
const AmikoHub = ({ onClose }) => {
  const [list, setList] = useState(loadLog)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const [more, setMore] = useState(false)
  const [ask, setAsk] = useState(null)
  const [askVal, setAskVal] = useState('')
  const endRef = useRef(null)
  const fileRef = useRef(null)
  const roomRef = useRef(null)
  const idRef = useRef(0)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [list, busy, ask])
  useEffect(() => {
    try { localStorage.setItem(LOG, JSON.stringify(list.filter((m) => !m.confirm && !m.node && !m.person).slice(-40))) } catch { /* ignore */ }
  }, [list])

  const add = (m) => { const id = `${Date.now()}_${idRef.current++}`; setList((l) => [...l, { id, t: Date.now(), ...m }]); return id }
  const patch = (id, p) => setList((l) => l.map((m) => (m.id === id ? { ...m, ...p } : m)))
  const pill = (t) => add({ k: 'pill', text: t })
  const fail = (e) => add({ from: 'hub', text: `⚠️ ${e.message || e}` })
  const guarded = async (fn) => { setBusy(true); try { await fn() } catch (e) { fail(e) } finally { setBusy(false) } }

  const confirm = (question, label, fn, danger) => {
    const id = add({ from: 'hub', text: question, confirm: { label, danger } })
    patch(id, { run: fn })
  }
  const answer = async (m, yes) => {
    patch(m.id, { confirm: null, text: `${m.text}\n\n${yes ? '✓ Confirmed' : '✕ Cancelled'}` })
    if (yes) await guarded(async () => { add({ from: 'hub', text: await m.run() }) })
  }

  const showPerson = (r) => {
    const u = r.user
    const state = r.banned ? '🚫 Banned' : r.mutedUntil > Date.now() ? `🔇 Muted until ${new Date(r.mutedUntil).toLocaleString()}` : '✅ In good standing'
    add({ from: 'hub', text: `👤 ${u.username}\nJoined ${ago(u.createdAt)} · last seen ${ago(u.lastSeen)}\n${state}`, person: { uid: u.uid, name: u.username, banned: r.banned, muted: r.mutedUntil > Date.now() } })
  }
  const personAct = (p, kind) => {
    if (kind === 'unban') return guarded(async () => { await adminUnban(null, p.uid); add({ from: 'hub', text: `✅ ${p.name} can log in again.` }) })
    if (kind === 'unmute') return guarded(async () => { await adminUnmute(null, p.uid); add({ from: 'hub', text: `✅ ${p.name} can send messages again.` }) })
    if (kind === 'ban') return confirm(`Ban ${p.name}? They are signed out and can't log in.`, 'Ban', async () => { await adminBan(null, 'Banned from the Hub', p.uid); return `🚫 ${p.name} is banned.` }, true)
    const hours = kind === 'mute7' ? 168 : 24
    return confirm(`Mute ${p.name} for ${hours === 24 ? '24 hours' : '7 days'}? They can read but not send.`, 'Mute', async () => { await adminMute(null, hours, p.uid); return `🔇 ${p.name} is muted.` })
  }

  const choose = async (key) => {
    setMenu(false)
    if (key === 'post') { pill('Post as Amiko Team'); return add({ from: 'hub', node: 'post' }) }
    if (key === 'tour') { onClose(); return setTimeout(() => window.dispatchEvent(new Event('amiko:tour')), 250) }
    if (key === 'find') return setAsk({ title: 'Find a person', ph: 'Username or email', go: (v) => guarded(async () => { pill(`Find ${v}`); showPerson(await adminFind(v)) }) })
    if (key === 'build') { pill('Build'); return add({ from: 'hub', text: `📦 Build ${CURRENT_BUILD}` }) }
    pill({ stats: 'Stats', reports: 'Reports', people: 'People', rooms: 'Room pictures', health: 'Health check' }[key])
    await guarded(async () => {
      if (key === 'people') { const r = await checkAnnouncer(); add({ from: 'hub', text: `👥 ${r.users ?? '?'} people receive your announcements.` }) }
      else if (key === 'stats') {
        const r = await adminStats(); const n = (v) => (v == null ? 'n/a' : v)
        add({ from: 'hub', stats: [['👥', 'People', n(r.users)], ['🟢', 'Online now', n(r.online)], ['🆕', 'Joined today', n(r.newToday)], ['📅', 'This week', n(r.newWeek)], ['💬', 'Messages 24h', n(r.messages24h)], ['⭕', 'Statuses 24h', n(r.statuses24h)], ['✨', 'Lyra today', n(r.aiToday)], ['🚩', 'Open reports', n(r.pendingReports)], ['🚫', 'Banned', n(r.banned)]], note: r.messages24hErr ? 'The message count could not be worked out just now. Try again in a moment.' : 'Online = open in the app within the last 2½ minutes.' })
      } else if (key === 'reports') {
        const { items } = await adminReports()
        add(items.length ? { from: 'hub', text: `🚩 ${items.length} open report${items.length > 1 ? 's' : ''}`, reports: items } : { from: 'hub', text: '🎉 No open reports.' })
      } else if (key === 'rooms') {
        const snap = await getDocs(query(collection(db, 'groups'), where('creatorId', '==', 'teenz'), where('isPublic', '==', true)))
        const rooms = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        add(rooms.length ? { from: 'hub', text: 'Tap a room to change its picture:', rooms } : { from: 'hub', text: 'No public rooms found.' })
      } else if (key === 'clean') {
        const r = await adminCleanup(false)
        if (!r.ghosts && !r.usernames) { add({ from: 'hub', text: '✨ Nothing to clean: no ghost accounts or stale usernames.' }); return }
        confirm(`🧹 Found ${r.ghosts} ghost account${r.ghosts === 1 ? '' : 's'} (login deleted, profile left behind) and ${r.usernames} stale username${r.usernames === 1 ? '' : 's'}.\n${r.sample.length ? '\n' + r.sample.join(', ') : ''}\n\nDelete them for good?`, 'Delete', async () => {
          const d = await adminCleanup(true)
          return `✅ Removed ${d.ghosts} ghost account${d.ghosts === 1 ? '' : 's'} and ${d.usernames} username${d.usernames === 1 ? '' : 's'}.`
        }, true)
      } else if (key === 'health') {
        const [a, p, ai] = await Promise.all([ping('/api/announce'), ping('/api/push'), ping('/api/ai')])
        let own = false
        try {
          const cfg = await getIceConfig()
          own = (cfg.iceServers || []).some((x) => [].concat(x.urls).some((u) => /^turns?:/.test(u) && !/openrelay\.metered\.ca/.test(u)))
        } catch { /* leave false */ }
        const turn = own
        add({ from: 'hub', health: [
          [a.ok && a.data.hasServiceAccount, 'Announce + Firebase key', ''],
          [p.ok && p.data.ok && p.data.firestore === 'ok' && p.data.auth === 'ok', 'Push', p.data.problem || `Firestore ${p.data.firestore || '—'} · Auth ${p.data.auth || '—'}`],
          [!!ai.data.configured, 'Lyra AI key', ai.data.configured ? 'set' : 'missing: add GROQ_API_KEY'],
          [turn, 'Calls relay (TURN)', turn ? `your own relay works (${turnStatus()})` : `no relay of your own (${turnStatus()}): far-away calls use a free backup relay that can be slow`],
          [true, `Build ${CURRENT_BUILD}`, ''],
        ] })
      }
    })
  }

  // typing in the box writes an announcement
  const submit = async (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v || busy) return
    setText('')
    add({ from: 'me', text: v })
    await guarded(async () => {
      const n = (await checkAnnouncer()).users
      const id = add({ from: 'hub', text: `Send this to ${n} people as Amiko Team?`, choose: true })
      patch(id, { send: v.slice(0, 1000) })
    })
  }
  const sendChoice = async (m, mode) => {
    patch(m.id, { choose: false, text: mode ? `${m.text}\n\n${mode === 'status' ? '✓ Posting as a status…' : '✓ Sending…'}` : `${m.text}\n\n✕ Cancelled` })
    if (!mode) return
    await guarded(async () => { await sendAnnouncement({ text: m.send, mode }); add({ from: 'hub', text: mode === 'status' ? '✅ Posted as an Amiko Team status.' : '✅ Sent to everyone as Amiko Team.' }) })
  }

  const reportAct = (r, kind) => guarded(async () => {
    if (kind === 'ban') { await adminBan(null, `Report: ${r.reason}`, r.reportedId); await adminResolveReport(r.id, 'actioned'); add({ from: 'hub', text: `🚫 ${r.reported} banned.` }) }
    else if (kind === 'mute') { await adminMute(null, 24, r.reportedId); await adminResolveReport(r.id, 'actioned'); add({ from: 'hub', text: `🔇 ${r.reported} muted for 24h.` }) }
    else { await adminResolveReport(r.id, 'dismissed'); add({ from: 'hub', text: `Dismissed the report on ${r.reported}.` }) }
    setList((l) => l.map((m) => (m.reports ? { ...m, reports: m.reports.filter((x) => x.id !== r.id) } : m)))
  })

  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    const room = roomRef.current
    if (!f || !room) return
    await guarded(async () => { await setRoomPicture(f, room) })
  }
  const setRoomPicture = async (f, room) => {
    const url = await uploadToCloudinary(f, 'image')
    await setRoomPhoto(room.id, url)
    add({ from: 'hub', text: `✅ Picture updated for ${room.name}` })
    toast.success('Room picture updated')
  }

  const hideHub = () => { setRowShown('hub', false); onClose(); toast('Amiko Hub hidden. Bring it back in Settings → Appearance.', { icon: '🙈' }) }
  const clearAll = () => { try { localStorage.removeItem(LOG) } catch { /* ignore */ } setList([]); setMore(false) }

  return (
    <ChatShell
      onBack={onClose}
      scrollRef={endRef}
      className="hub-chat"
      avatar={<span className="ai-orb hub-orb sm">A</span>}
      title={<>Amiko Hub <span className="ai-tag dev">DEV</span></>}
      status={busy ? <>working<span className="typing-dots"><i /><i /><i /></span></> : 'developer tools'}
      actions={<button type="button" className="hb" aria-label="More" onClick={(e) => { e.stopPropagation(); setMore((v) => !v) }}><Ico name="more" /></button>}
      overlay={more && (
        <div className="hub-more" onClick={() => setMore(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={hideHub}>🙈 Hide Amiko Hub</button>
            <button type="button" onClick={clearAll}>🧹 Clear history</button>
          </div>
        </div>
      )}
      footer={(
        <>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
          {ask && (
            <form className="hub-ask" onSubmit={(e) => { e.preventDefault(); const v = askVal.trim(); if (!v) return; const g = ask.go; setAsk(null); setAskVal(''); g(v) }}>
              <b>{ask.title}</b>
              <div><input autoFocus value={askVal} onChange={(e) => setAskVal(e.target.value)} placeholder={ask.ph} /><button type="submit">Go</button><button type="button" onClick={() => { setAsk(null); setAskVal('') }}>✕</button></div>
            </form>
          )}
          <form className="msg-input-bar" onSubmit={submit}>
            {menu && (
              <div className="media-menu hub-menu" onClick={(e) => e.stopPropagation()}>
                {MENU.map(([k, ic, l]) => <button key={k} type="button" onClick={() => choose(k)}><i>{ic}</i><span>{l}</span></button>)}
              </div>
            )}
            <button type="button" className={`ib attach ${menu ? 'open' : ''}`} aria-label="Options" onClick={() => setMenu((v) => !v)}><Ico name="plus" size={22} /></button>
            <input className="msg-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write an announcement…" maxLength={1000} />
            <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} disabled={!text.trim() || busy} aria-label="Send"><Ico name="send" size={20} /></button>
          </form>
        </>
      )}
    >
      {list.length === 0 && <div className="hub-empty"><span className="ai-orb hub-orb">A</span><b>Amiko Hub</b><p>Tap ＋ to pick an option: stats, reports, find a person, post as Amiko Team and more. Whatever you type below goes out as an announcement, after you confirm.</p></div>}
      {withDays(list, (m) => {
        if (m.k === 'pill') return <div key={m.id} className="hub-pill"><span>{m.text} · {fmtClock(m.t)}</span></div>
        return (
          <Bubble key={m.id} mine={m.from === 'me'} t={m.t} wide={!!(m.node || m.stats || m.reports || m.rooms || m.health)}>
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
            {m.rooms && <div className="hub-rooms">{m.rooms.map((r) => <button key={r.id} type="button" onClick={() => { roomRef.current = r; fileRef.current?.click() }}>{r.photoURL ? <img src={r.photoURL} alt="" /> : <span>🖼️</span>}{r.name}</button>)}</div>}
            {m.person && (
              <div className="hub-actions">
                {m.person.muted ? <button type="button" onClick={() => personAct(m.person, 'unmute')}>🔊 Unmute</button> : <><button type="button" onClick={() => personAct(m.person, 'mute')}>🔇 Mute 24h</button><button type="button" onClick={() => personAct(m.person, 'mute7')}>🔇 7 days</button></>}
                {m.person.banned ? <button type="button" onClick={() => personAct(m.person, 'unban')}>✅ Unban</button> : <button type="button" className="danger" onClick={() => personAct(m.person, 'ban')}>🚫 Ban</button>}
              </div>
            )}
            {m.confirm && <div className="hub-actions"><button type="button" className={m.confirm.danger ? 'danger' : 'primary'} onClick={() => answer(m, true)}>{m.confirm.label}</button><button type="button" onClick={() => answer(m, false)}>Cancel</button></div>}
            {m.choose && <div className="hub-actions"><button type="button" className="primary" onClick={() => sendChoice(m, 'message')}>Send as message</button><button type="button" onClick={() => sendChoice(m, 'status')}>Post as status</button><button type="button" onClick={() => sendChoice(m, null)}>Cancel</button></div>}
          </Bubble>
        )
      })}
      {busy && <Typing />}
    </ChatShell>
  )
}

export default AmikoHub
