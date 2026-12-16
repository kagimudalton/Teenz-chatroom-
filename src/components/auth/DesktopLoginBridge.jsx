import { useEffect, useState } from 'react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { auth } from '../../services/firebase.js'
import { apiBase } from '../../utils/apiBase.js'
import { isNativeApp } from '../../utils/platform.js'

// Read once at load: the router redirects away and drops the address parameters.
const readCode = () => {
  try {
    const q = new URLSearchParams(window.location.search).get('desktop_login')
    if (q && /^[a-f0-9]{48}$/.test(q)) { sessionStorage.setItem('amiko_desktop_code', q); return q }
    const s = sessionStorage.getItem('amiko_desktop_code')
    return s && /^[a-f0-9]{48}$/.test(s) ? s : null
  } catch { return null }
}
const CODE = typeof window !== 'undefined' ? readCode() : null

/** Browser side of "Continue with Google" in the Windows app: once you are signed in here, the app is signed in too. */
const DesktopLoginBridge = () => {
  const { user } = useAuth()
  const [state, setState] = useState('wait')
  useEffect(() => {
    if (!CODE || isNativeApp() || !user) return
    let dead = false
    ;(async () => {
      try {
        const t = await auth.currentUser.getIdToken()
        const res = await fetch(`${apiBase()}/api/desktop-auth`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ code: CODE }) })
        if (!res.ok) throw new Error('failed')
        try { sessionStorage.removeItem('amiko_desktop_code') } catch { /* ignore */ }
        if (!dead) { setState('done'); setTimeout(() => { try { window.close() } catch { /* browsers only allow this sometimes */ } }, 2500) }
      } catch { if (!dead) setState('error') }
    })()
    return () => { dead = true }
  }, [user])

  if (!CODE || isNativeApp()) return null
  if (!user) return <div className="desktop-bridge bar">Sign in here to connect your Amiko desktop app 🖥️</div>
  return (
    <div className="desktop-bridge full">
      <div>
        <div className="desktop-bridge-icon">{state === 'done' ? '✅' : state === 'error' ? '⚠️' : '⏳'}</div>
        <h2>{state === 'done' ? "You're connected" : state === 'error' ? 'Could not connect' : 'Connecting your desktop app…'}</h2>
        <p>{state === 'done' ? 'Go back to the Amiko desktop app. It signs in by itself in a few seconds. You can close this tab.' : state === 'error' ? 'Close this tab, then click "Continue with Google" in the desktop app and try again.' : 'One moment.'}</p>
      </div>
    </div>
  )
}

export default DesktopLoginBridge
