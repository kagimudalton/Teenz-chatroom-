import { useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { deleteMyAccount, usesPassword } from '../../services/deleteAccountService.js'

/** Danger zone: permanently delete this account and remove it from every other user's app. */
const DeleteAccount = () => {
  const { userProfile } = useAuth()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const name = userProfile?.username || ''
  const ready = typed.trim().toLowerCase() === 'delete' && (!usesPassword() || password)

  const go = async () => {
    setBusy(true)
    try {
      await deleteMyAccount(password)
      toast.success('Your account has been deleted. Goodbye 👋')
      window.location.href = '/login'
    } catch (e) { toast.error(e.message || 'Could not delete the account', { duration: 7000 }); setBusy(false) }
  }

  return (
    <div className="security-settings" style={{ borderColor: 'rgba(239,68,68,.45)' }}>
      <h3 style={{ color: '#ff6b6b' }}>⚠️ Delete account</h3>
      {!open ? (
        <>
          <p style={{ fontSize: '.8rem', color: 'var(--text-secondary)', margin: '4px 0 10px' }}>Permanently remove your account{name ? ` (@${name})` : ''} and everything in it.</p>
          <button type="button" onClick={() => setOpen(true)} style={{ padding: '10px 16px', borderRadius: 12, background: 'rgba(239,68,68,.15)', color: '#ff6b6b', border: '1px solid rgba(239,68,68,.5)' }}>Delete my account…</button>
        </>
      ) : (
        <>
          <ul style={{ fontSize: '.82rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '6px 0 10px 18px' }}>
            <li>Your profile, username and login are erased and <b>cannot be recovered</b>.</li>
            <li>All your chats are deleted <b>for the other people too</b>, with every message.</li>
            <li>You leave all groups, your statuses disappear, and you vanish from everyone's contacts.</li>
          </ul>
          {usesPassword() && <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" style={{ width: '100%', padding: 10, borderRadius: 12, marginBottom: 8, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />}
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder='Type "delete" to confirm' style={{ width: '100%', padding: 10, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" disabled={!ready || busy} onClick={go} style={{ flex: 1, padding: 12, borderRadius: 12, background: ready ? '#EF4444' : 'rgba(239,68,68,.25)', color: '#fff', fontWeight: 700 }}>{busy ? 'Deleting…' : 'Delete forever'}</button>
            <button type="button" disabled={busy} onClick={() => { setOpen(false); setTyped(''); setPassword('') }} style={{ padding: '0 16px' }}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}

export default DeleteAccount
