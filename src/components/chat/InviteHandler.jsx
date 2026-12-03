import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import { lookupUserByUsername, saveContact } from '../../services/contactsService.js'
import { getOrCreateConversation } from '../../services/chatService.js'
import { takeInvite, clearInvite } from '../../services/inviteService.js'
import { autoJoinLounge } from '../../services/roomsService.js'
import UserAvatar from '../ui/UserAvatar.jsx'

/** Handles invite links (/u/name) after sign-in and puts new users in Teenz Lounge. */
const InviteHandler = ({ onStart }) => {
  const { user } = useAuth()
  const { ready } = useContacts()
  const [inviter, setInviter] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (user) autoJoinLounge(user.uid) }, [user])

  useEffect(() => {
    if (!user || !ready) return
    const check = () => {
      const name = takeInvite()
      if (!name) return
      lookupUserByUsername(name, user.uid).then((p) => { if (p) setInviter(p); else clearInvite() }).catch(() => clearInvite())
    }
    check()
    window.addEventListener('teenz-invite', check)
    return () => window.removeEventListener('teenz-invite', check)
  }, [user, ready])

  if (!inviter) return null
  const close = () => { clearInvite(); setInviter(null) }
  const accept = async () => {
    setBusy(true)
    try {
      await saveContact(user.uid, inviter.uid, '')
      const id = await getOrCreateConversation(user.uid, inviter.uid)
      clearInvite(); setInviter(null)
      onStart(id, inviter)
      toast.success(`You and @${inviter.username} are connected 🎉`)
    } catch { toast.error('Could not connect, try again') } finally { setBusy(false) }
  }

  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><UserAvatar user={inviter} size={72} /></div>
        <h2 style={{ marginTop: 12 }}>@{inviter.username}</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '6px 0 16px' }}>invited you to chat on Teenz</p>
        <button className="auth-submit-btn" disabled={busy} onClick={accept}>{busy ? 'Connecting…' : 'Add & say hi 👋'}</button>
        <button type="button" onClick={close} style={{ marginTop: 10, background: 'none', color: 'var(--text-muted)' }}>Not now</button>
      </div>
    </div>
  )
}

export default InviteHandler
