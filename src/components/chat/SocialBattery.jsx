import { useState } from 'react'
import { doc, updateDoc, deleteField } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import toast from 'react-hot-toast'

export const BATTERY = {
  full: { icon: '🟢', label: 'Full · up for chatting' },
  low: { icon: '🪫', label: 'Low · short replies' },
  charging: { icon: '🔌', label: 'Recharging · back later' },
}
export const batteryLine = (b) => (b && BATTERY[b.level] && (!b.until || b.until > Date.now()) ? `${BATTERY[b.level].icon} ${BATTERY[b.level].label}` : '')

const untilOptions = [
  ['1h', 'For 1 hour', () => Date.now() + 3600000],
  ['tonight', 'Until tomorrow morning', () => { const d = new Date(); d.setDate(d.getDate() + (d.getHours() >= 7 ? 1 : 0)); d.setHours(7, 0, 0, 0); return d.getTime() }],
  ['manual', 'Until I change it', () => null],
]

/** One tap tells friends how available you are, so nobody has to explain a late reply. */
const SocialBattery = () => {
  const { user, userProfile, refreshProfile } = useAuth()
  const [until, setUntil] = useState('1h')
  const current = userProfile?.battery && batteryLine(userProfile.battery) ? userProfile.battery : null

  const set = async (level) => {
    try {
      const u = untilOptions.find(([k]) => k === until)[2]()
      await updateDoc(doc(db, 'users', user.uid), { battery: { level, until: u } })
      await refreshProfile()
      toast.success('Your friends can see it now')
    } catch { toast.error('Could not save. Try again.') }
  }
  const clear = async () => {
    try { await updateDoc(doc(db, 'users', user.uid), { battery: deleteField() }); await refreshProfile() } catch { toast.error('Could not clear it') }
  }

  return (
    <div className="battery-box">
      <p className="set-hint" style={{ margin: 0 }}>Tell friends how much energy you have for chatting. It shows under your name in their chat with you.</p>
      <div className="battery-choices">
        {Object.entries(BATTERY).map(([k, v]) => (
          <button key={k} type="button" className={`battery-btn ${current?.level === k ? 'on' : ''}`} onClick={() => set(k)}>
            <span>{v.icon}</span><b>{k === 'full' ? 'Full' : k === 'low' ? 'Low' : 'Recharging'}</b>
          </button>
        ))}
      </div>
      <select value={until} onChange={(e) => setUntil(e.target.value)}>
        {untilOptions.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {current && <button type="button" className="set-chip-btn" onClick={clear}>Clear · {batteryLine(current)}</button>}
    </div>
  )
}
export default SocialBattery
