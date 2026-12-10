import { useEffect, useState, useCallback } from 'react'
import { alarmPermissions, openAlarmSettings } from '../../services/nativeNotify.js'
import { isNativeApp } from '../../utils/platform.js'

const ROWS = [
  ['notifications', '🔔 Notifications', 'Messages, calls, reminders and time capsules'],
  ['exact', '⏰ Exact alarms', 'Reminders and capsules ring on the minute'],
  ['fullscreen', '📱 Wake the screen', 'Light up a locked phone for calls and reminders'],
]

/** Shows which phone permissions are on and opens the right settings page for the ones that are not. */
const PhonePermissions = () => {
  const [p, setP] = useState(null)
  const refresh = useCallback(() => { alarmPermissions().then(setP) }, [])
  useEffect(() => {
    if (!isNativeApp()) return
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])
  if (!isNativeApp() || !p) return null
  return (
    <div className="perm-list">
      {ROWS.map(([k, title, sub]) => (
        <div key={k} className="perm-row">
          <div><b>{title}</b><div className="set-hint" style={{ margin: 0 }}>{sub}</div></div>
          {p[k] !== false ? <span className="perm-ok">✅ On</span> : <button type="button" className="set-chip-btn" style={{ flex: '0 0 auto', minWidth: 0 }} onClick={() => openAlarmSettings(k)}>Allow</button>}
        </div>
      ))}
    </div>
  )
}
export default PhonePermissions
