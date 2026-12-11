import { useState } from 'react'
import { hasPin, setPin, checkPin, clearAllLocks } from '../../services/chatLock.js'
import toast from 'react-hot-toast'

/** Enter the PIN for locked chats, or create it the first time. */
const PinModal = ({ uid, onDone, onClose }) => {
  const creating = !hasPin(uid)
  const [pin, setP] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!/^\d{4,8}$/.test(pin)) return setErr('Use 4 to 8 digits')
    setBusy(true)
    try {
      if (creating) {
        if (pin !== again) { setBusy(false); return setErr('The two PINs do not match') }
        await setPin(uid, pin)
        onDone()
      } else {
        const r = await checkPin(uid, pin)
        if (r.ok) onDone()
        else setErr(r.wait ? `Too many tries. Wait ${r.wait} seconds.` : 'Wrong PIN')
      }
    } finally { setBusy(false); setP(''); setAgain('') }
  }
  const forgot = () => {
    if (window.confirm('Remove the PIN and all chat locks on this phone? Your chats are not deleted, they just show in the normal list again.')) {
      clearAllLocks(uid); toast.success('Locks removed'); onClose()
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="modal-header"><h2>🔒 {creating ? 'Create a PIN' : 'Locked chats'}</h2><button type="button" className="modal-close" onClick={onClose}>✕</button></div>
        <div className="profile-content" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="set-hint" style={{ margin: 0 }}>{creating ? 'Chats you lock are hidden until you enter this PIN. It stays on this phone.' : 'Enter your PIN to see them.'}</p>
          <input type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setP(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="PIN (4 to 8 digits)" />
          {creating && <input type="password" inputMode="numeric" value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="Type it again" />}
          {err && <div className="form-error" style={{ color: '#ff6b6b', fontSize: '.85rem' }}>{err}</div>}
          <button className="auth-submit-btn" disabled={busy}>{creating ? 'Save PIN' : 'Unlock'}</button>
          {!creating && <button type="button" className="set-chip-btn" onClick={forgot}>Forgot PIN</button>}
        </div>
      </form>
    </div>
  )
}
export default PinModal
