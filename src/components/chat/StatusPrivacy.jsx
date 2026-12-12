import { useState, useEffect } from 'react'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import toast from 'react-hot-toast'

/** Who can see MY status. Applies to statuses you post from now on. */
const StatusPrivacy = () => {
  const { user, userProfile, refreshProfile } = useAuth()
  const { contactIds, nameOf } = useContacts()
  const saved = userProfile?.statusPrivacy || {}
  const [mode, setMode] = useState(saved.mode || 'savedMe')
  const [hide, setHide] = useState(saved.hideFrom || [])
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState([])

  useEffect(() => {
    if (!open) return
    let live = true
    Promise.all([...contactIds].map((uid) => getDoc(doc(db, 'users', uid)).then((s) => (s.exists() ? { ...s.data(), uid } : { uid, username: 'User' })).catch(() => ({ uid, username: 'User' }))))
      .then((l) => { if (live) setPeople(l) })
    return () => { live = false }
  }, [open, contactIds])

  const save = async (m, h) => {
    try { await updateDoc(doc(db, 'users', user.uid), { statusPrivacy: { mode: m, hideFrom: h } }); await refreshProfile(); toast.success('Saved. It applies to statuses you post from now on.') } catch { toast.error('Could not save') }
  }
  const pickMode = (m) => { setMode(m); save(m, hide) }
  const toggle = (uid) => { const h = hide.includes(uid) ? hide.filter((x) => x !== uid) : [...hide, uid]; setHide(h); save(mode, h) }

  return (
    <div className="battery-box">
      <p className="set-hint" style={{ margin: 0 }}>Who can see my status</p>
      <label className="checkbox-label"><input type="radio" name="stp" checked={mode === 'savedMe'} onChange={() => pickMode('savedMe')} /><span className="checkmark" />Everyone who saved me</label>
      <label className="checkbox-label"><input type="radio" name="stp" checked={mode === 'mutual'} onChange={() => pickMode('mutual')} /><span className="checkmark" />Only people I saved too</label>
      <button type="button" className="set-chip-btn" onClick={() => setOpen((v) => !v)}>{open ? 'Hide list' : `Hide from… ${hide.length ? `(${hide.length})` : ''}`}</button>
      {open && (people.length === 0 ? <p className="set-hint" style={{ margin: 0 }}>Save some contacts first, then you can hide your status from specific ones.</p> : people.map((p) => (
        <label key={p.uid} className="checkbox-label"><input type="checkbox" checked={hide.includes(p.uid)} onChange={() => toggle(p.uid)} /><span className="checkmark" />{nameOf(p)}</label>
      )))}
    </div>
  )
}
export default StatusPrivacy
