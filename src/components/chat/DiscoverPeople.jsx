import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { getOrCreateRequestConversation } from '../../services/chatService.js'
import { getUserProfile } from '../../services/contactsService.js'
import { blockUser, reportUser } from '../../services/userService.js'
import { INTERESTS, getMyDiscover, showMeInDiscover, hideFromDiscover, listDiscover } from '../../services/discoverService.js'
import UserAvatar from '../ui/UserAvatar.jsx'

/** Opt-in directory: only people who switch it on are listed. */
const DiscoverPeople = ({ onStartChat }) => {
  const { user, userProfile, refreshProfile } = useAuth()
  const [mine, setMine] = useState(undefined) // undefined = loading, null = hidden
  const [picked, setPicked] = useState([])
  const [people, setPeople] = useState([])
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const [m, list] = await Promise.all([getMyDiscover(user.uid), listDiscover()])
      setMine(m); setPicked(m?.interests || [])
      const blocked = userProfile?.blockedUsers || []
      setPeople(list.filter((p) => p.uid !== user.uid && !blocked.includes(p.uid)))
    } catch { setMine(null); toast.error('Could not load people') }
  }
  useEffect(() => { load() /* eslint-disable-next-line */ }, [])

  const toggle = (i) => setPicked((p) => p.includes(i) ? p.filter((x) => x !== i) : p.length >= 5 ? p : [...p, i])

  const turnOn = async () => {
    setBusy(true)
    try { await showMeInDiscover(user.uid, userProfile, picked); toast.success('You are now visible in Discover'); await load() }
    catch { toast.error('Could not save') } finally { setBusy(false) }
  }
  const turnOff = async () => {
    setBusy(true)
    try { await hideFromDiscover(user.uid); toast.success('You are hidden again'); await load() }
    catch { toast.error('Could not hide you') } finally { setBusy(false) }
  }

  const sayHi = async (p) => {
    try {
      const id = await getOrCreateRequestConversation(user.uid, p.uid)
      const prof = await getUserProfile(p.uid)
      onStartChat(id, prof || p)
    } catch { toast.error('Could not start the chat') }
  }
  const block = async (p) => {
    if (!window.confirm(`Block @${p.username}?`)) return
    try { await blockUser(user.uid, p.uid); await refreshProfile(); setPeople((l) => l.filter((x) => x.uid !== p.uid)); toast.success('Blocked') } catch { toast.error('Could not block') }
  }
  const report = async (p) => {
    if (!window.confirm(`Report @${p.username} to the Teenz team?`)) return
    try { await reportUser(user.uid, p.uid, 'Reported from Discover'); toast.success('Reported, thank you') } catch { toast.error('Could not send the report') }
  }

  const chip = (on) => ({ padding: '6px 10px', borderRadius: 999, fontSize: '.8rem', background: on ? 'rgba(0,229,255,.22)' : 'rgba(255,255,255,.07)', border: '1px solid var(--border)' })

  if (mine === undefined) return <p style={{ padding: 12 }}>Loading…</p>

  return (
    <div>
      <div style={{ padding: 12, borderRadius: 14, background: 'rgba(255,255,255,.06)', border: '1px solid var(--border)', marginBottom: 10 }}>
        <b>{mine ? "You're visible in Discover" : 'Show me in Discover'}</b>
        <p style={{ fontSize: '.8rem', color: 'var(--text-secondary)', margin: '4px 0 8px' }}>Others will see your username, photo, short bio and up to 5 interests. Never your email or phone. You can hide any time.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {INTERESTS.map((i) => <button key={i} type="button" onClick={() => toggle(i)} style={chip(picked.includes(i))}>{i}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button type="button" className="auth-submit-btn" disabled={busy || picked.length === 0} onClick={turnOn}>{mine ? 'Update' : 'Show me'}</button>
          {mine && <button type="button" onClick={turnOff} disabled={busy} style={{ padding: '0 14px' }}>Hide me</button>}
        </div>
        {picked.length === 0 && <small style={{ color: 'var(--text-muted)' }}>Pick at least one interest.</small>}
      </div>

      {people.length === 0 && <p style={{ padding: 8, color: 'var(--text-secondary)' }}>Nobody else is listed yet. Be the first, and invite friends!</p>}
      {people.map((p) => (
        <div key={p.uid} style={{ padding: 10, borderRadius: 14, background: 'rgba(255,255,255,.05)', border: '1px solid var(--border)', marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <UserAvatar user={p} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>@{p.username}</b>
              {p.bio && <div style={{ fontSize: '.8rem', color: 'var(--text-secondary)' }}>{p.bio}</div>}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '8px 0' }}>
            {(p.interests || []).map((i) => <span key={i} style={{ ...chip(false), padding: '3px 8px', fontSize: '.72rem' }}>{i}</span>)}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="auth-submit-btn" style={{ flex: 1 }} onClick={() => sayHi(p)}>👋 Say hi</button>
            <button type="button" onClick={() => block(p)} title="Block" style={{ padding: '0 12px' }}>🚫</button>
            <button type="button" onClick={() => report(p)} title="Report" style={{ padding: '0 12px' }}>🚩</button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default DiscoverPeople
