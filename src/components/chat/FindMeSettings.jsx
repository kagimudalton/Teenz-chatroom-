import { useState } from 'react'
import { doc, setDoc, deleteField } from 'firebase/firestore'
import toast from 'react-hot-toast'
import { db } from '../../services/firebase.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { registerEmailIndex, removeEmailIndex, registerPhoneIndex, removePhoneIndexByHash } from '../../services/findService.js'

/** Choose how people can find you. Email is the default; a phone number is entirely optional. */
const FindMeSettings = () => {
  const { user, userProfile, refreshProfile } = useAuth()
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const byEmail = userProfile?.findByEmail !== false
  const hasPhone = !!userProfile?.phoneHash

  const run = async (fn) => { setBusy(true); try { await fn(); await refreshProfile() } catch (e) { toast.error(e.message || 'Could not save') } finally { setBusy(false) } }
  const save = (data) => setDoc(doc(db, 'users', user.uid), data, { merge: true })

  const toggleEmail = (on) => run(async () => {
    if (on) await registerEmailIndex(user.uid, user.email); else await removeEmailIndex(user.email)
    await save({ findByEmail: on })
    toast.success(on ? 'People who know your email can find you' : 'Nobody can find you by email now')
  })
  const addPhone = () => run(async () => {
    const hash = await registerPhoneIndex(user.uid, phone)
    await save({ phoneHash: hash, phoneHint: '••• ' + phone.replace(/\D/g, '').slice(-3) })
    setPhone(''); toast.success('Phone number added (stored only as a one-way code)')
  })
  const removePhone = () => run(async () => {
    await removePhoneIndexByHash(userProfile.phoneHash)
    await save({ phoneHash: deleteField(), phoneHint: deleteField() })
    toast.success('Phone number removed')
  })

  return (
    <div className="security-settings">
      <h3>🔎 How people find you</h3>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '.9rem' }}>
        <input type="checkbox" checked={byEmail} disabled={busy} onChange={(e) => toggleEmail(e.target.checked)} />
        Let people who know my email find me
      </label>
      <p style={{ fontSize: '.78rem', color: 'var(--text-muted)', margin: '8px 0 10px' }}>
        A phone number is <b>optional</b>. Teenz works fully with email only. If you add one, only a one-way code is saved, never the number itself.
      </p>
      {hasPhone ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '.9rem' }}>
          <span style={{ flex: 1 }}>📱 Findable by phone ({userProfile.phoneHint})</span>
          <button type="button" disabled={busy} onClick={removePhone}>Remove</button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Add phone number (optional)" style={{ flex: 1, minWidth: 0, padding: 10, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }} />
          <button type="button" disabled={busy || phone.replace(/\D/g, '').length < 7} onClick={addPhone}>Add</button>
        </div>
      )}
    </div>
  )
}

export default FindMeSettings
