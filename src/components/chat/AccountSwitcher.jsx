import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { getSavedAccounts, removeSavedAccount } from '../../services/accountsService.js'
import { signInWithGoogle, signInWithEmail, getFriendlyAuthError } from '../../services/authService.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import toast from 'react-hot-toast'

const AccountSwitcher = () => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState(getSavedAccounts())
  const [switching, setSwitching] = useState(false)
  const [pwFor, setPwFor] = useState(null) // email account waiting for its password
  const [pw, setPw] = useState('')

  const otherAccounts = accounts.filter(a => a.uid !== user?.uid)

  const handleSwitch = async (account) => {
    setSwitching(true)
    try {
      if (account.authProvider === 'google') {
        // Don't await sign-out first — Firebase simply replaces the current
        // session when a new Google account signs in. Awaiting anything here
        // consumes the browser's "recent click" window and gets the popup blocked.
        if (user?.uid) {
          updateDoc(doc(db, 'users', user.uid), { isOnline: false, lastSeen: serverTimestamp() }).catch(() => {})
        }
        const signedInUser = await signInWithGoogle({ ageVerified: true, rememberMe: true })
        if (signedInUser) navigate('/chat', { replace: true })
        // If signedInUser is null, a redirect-based fallback kicked in and the page is navigating away.
      } else {
        setPwFor(account); setPw('')
      }
    } catch (err) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        toast.error('Could not switch accounts. Please try again.')
      }
    } finally {
      setSwitching(false)
    }
  }

  const submitPassword = async (e) => {
    e.preventDefault()
    if (!pw || switching) return
    setSwitching(true)
    try {
      if (user?.uid) updateDoc(doc(db, 'users', user.uid), { isOnline: false, lastSeen: serverTimestamp() }).catch(() => {})
      await signInWithEmail({ email: pwFor.email, password: pw, rememberMe: true })
      window.location.replace('/chat')
    } catch (err) {
      toast.error(getFriendlyAuthError?.(err) || 'Wrong password, try again')
      setSwitching(false)
    }
  }

  const handleRemove = (e, uid) => {
    e.stopPropagation()
    removeSavedAccount(uid)
    setAccounts(getSavedAccounts())
  }

  const handleAddAccount = async () => {
    await logout()
    navigate('/login')
  }

  if (otherAccounts.length === 0) {
    return (
      <div className="account-switcher">
        <h3>Accounts</h3>
        <button className="add-account-btn" onClick={handleAddAccount}>+ Add another account</button>
      </div>
    )
  }

  return (
    <div className="account-switcher">
      <h3>Switch account</h3>
      <div className="account-switcher-list">
        {otherAccounts.map(account => (
          <div key={account.uid} className="account-switcher-item" onClick={() => !switching && handleSwitch(account)}>
            <UserAvatar user={account} size={42} />
            <div className="account-switcher-info">
              <span className="account-switcher-name">{account.username}</span>
              <span className="account-switcher-email">{account.email}</span>
            </div>
            <button className="account-switcher-remove" onClick={(e) => handleRemove(e, account.uid)} title="Forget this account">✕</button>
          </div>
        ))}
      </div>
      <button className="add-account-btn" onClick={handleAddAccount} disabled={switching}>+ Add another account</button>
      {pwFor && (
        <form onSubmit={submitPassword} style={{ marginTop: 10, padding: 12, borderRadius: 14, background: 'rgba(255,255,255,.06)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: '.85rem', marginBottom: 8 }}>Password for <b>{pwFor.email}</b></div>
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoComplete="current-password"
            style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="submit" className="auth-submit-btn" disabled={switching || !pw}>{switching ? 'Switching…' : 'Switch'}</button>
            <button type="button" onClick={() => setPwFor(null)} style={{ padding: '0 14px' }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}

export default AccountSwitcher
