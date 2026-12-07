import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { initE2EE, startFresh, restoreFromBackup } from '../../services/e2eeService.js'
import { startNativeNotify } from '../../services/nativeNotify.js'

/** Sets up private chats when the app opens. Only asks a question when this phone is new but a backup exists. */
const E2EESetup = () => {
  const { user } = useAuth()
  const [needRestore, setNeedRestore] = useState(false)
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    let alive = true
    initE2EE(user.uid).then((r) => { if (!alive) return; if (r.status === 'restore-available') setNeedRestore(true); else startNativeNotify(user.uid) }).catch((e) => { console.warn('E2EE init failed', e); toast.error(`Private chats could not start on this phone (${e?.code || e?.message || 'unknown'}). Others may not be able to message you privately. Tell the app admin.`, { id: 'e2ee-init', duration: 12000 }) })
    return () => { alive = false }
  }, [user])

  if (!needRestore) return null
  const restore = async (e) => {
    e.preventDefault(); setBusy(true)
    try { await restoreFromBackup(user.uid, pw); setNeedRestore(false); startNativeNotify(user.uid); toast.success('Your private chats are back 🔓') }
    catch (err) { toast.error(err.message === 'wrong-password' ? 'Wrong backup password' : 'Could not restore') } finally { setBusy(false) }
  }
  const fresh = async () => {
    setBusy(true)
    try { await startFresh(user.uid); setNeedRestore(false); startNativeNotify(user.uid); toast('Starting fresh. Older private messages stay locked on this phone.') } finally { setBusy(false) }
  }
  return (
    <div className="modal-overlay">
      <form className="modal-card" onSubmit={restore} style={{ padding: 20 }}>
        <h2>🔐 Restore your private chats?</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '8px 0 12px', fontSize: '.9rem' }}>You made a backup earlier. Enter its password to read your older private messages on this phone.</p>
        <input type="password" autoFocus placeholder="Backup password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off"
          style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button type="submit" className="auth-submit-btn" disabled={busy || !pw}>{busy ? 'Working…' : 'Restore'}</button>
          <button type="button" onClick={fresh} disabled={busy} style={{ padding: '0 14px' }}>Start fresh</button>
        </div>
      </form>
    </div>
  )
}

export default E2EESetup
