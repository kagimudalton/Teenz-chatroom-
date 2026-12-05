import { useEffect, useState } from 'react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { getSafetyNumber } from '../../services/e2eeService.js'

/** Both people see the same numbers. If they match, nobody is listening in between. */
const SafetyNumber = ({ peerUid, peerName, onClose }) => {
  const { user } = useAuth()
  const [groups, setGroups] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { getSafetyNumber(user.uid, peerUid).then(setGroups).catch(() => setErr('Could not load the security code')) }, [user, peerUid])
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ padding: 20, textAlign: 'center' }}>
        <h2>🔐 Verify {peerName}</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '.88rem', margin: '8px 0 14px' }}>Ask {peerName} to open this same screen. If the numbers match exactly, your chat is private. Compare them in person or on a call you trust.</p>
        {err && <p style={{ color: '#ff8a8a' }}>{err}</p>}
        {!groups && !err && <p>Loading…</p>}
        {groups && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontFamily: 'monospace', fontSize: '1.15rem', letterSpacing: 1 }}>
            {groups.map((g, i) => <span key={i}>{g}</span>)}
          </div>
        )}
        <button type="button" className="auth-submit-btn" style={{ marginTop: 16 }} onClick={onClose}>Done</button>
      </div>
    </div>
  )
}

export default SafetyNumber
