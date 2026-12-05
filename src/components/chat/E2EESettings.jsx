import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { createBackup, hasBackup } from '../../services/e2eeService.js'

const E2EESettings = () => {
  const { user } = useAuth()
  const [saved, setSaved] = useState(null)
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { hasBackup(user.uid).then(setSaved).catch(() => {}) }, [user])

  const save = async (e) => {
    e.preventDefault()
    if (pw.length < 10) return toast.error('Use at least 10 characters')
    if (pw !== pw2) return toast.error('The two passwords do not match')
    setBusy(true)
    try { await createBackup(user.uid, pw); setSaved(new Date()); setOpen(false); setPw(''); setPw2(''); toast.success('Backup saved 🔐') }
    catch { toast.error('Could not save the backup') } finally { setBusy(false) }
  }
  const input = { width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)', marginTop: 8 }
  return (
    <div className="security-settings" style={{ margin: '12px 0' }}>
      <h3>🔒 Private chats</h3>
      <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)' }}>Your text messages are locked on your phone and can only be opened by you and the person you write to. Not even Teenz can read them.</p>
      <p style={{ fontSize: '.85rem', marginTop: 6 }}>{saved ? `✅ Backup saved${saved instanceof Date ? ' on ' + saved.toLocaleDateString() : ''}` : '⚠️ No backup yet. If you lose this phone, your older private messages cannot be recovered.'}</p>
      {!open ? (
        <button type="button" className="auth-submit-btn" style={{ marginTop: 8 }} onClick={() => setOpen(true)}>{saved ? 'Update backup' : 'Back up my chats'}</button>
      ) : (
        <form onSubmit={save}>
          <small style={{ color: 'var(--text-muted)' }}>Choose a strong password. We can't reset it. You'll need it to restore on a new phone.</small>
          <input type="password" placeholder="Backup password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" style={input} />
          <input type="password" placeholder="Repeat password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" style={input} />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="submit" className="auth-submit-btn" disabled={busy}>{busy ? 'Saving…' : 'Save backup'}</button>
            <button type="button" onClick={() => setOpen(false)} style={{ padding: '0 14px' }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}

export default E2EESettings
