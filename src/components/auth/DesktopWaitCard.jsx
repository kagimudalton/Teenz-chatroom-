import { useEffect, useState } from 'react'

/** Desktop app only: shown while the browser finishes "Continue with Google". */
const DesktopWaitCard = () => {
  const [on, setOn] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const f = (e) => { const w = e.detail?.phase === 'waiting'; setOn(w); setSlow(false) }
    window.addEventListener('amiko:desktop-login', f)
    return () => window.removeEventListener('amiko:desktop-login', f)
  }, [])
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setSlow(true), 12000)
    return () => clearTimeout(t)
  }, [on])
  if (!on) return null
  return (
    <div className="desktop-wait" role="dialog" aria-label="Waiting for your browser">
      <div className="desktop-wait-card">
        <div className="desktop-wait-spin" />
        <h3>Finish signing in in your browser</h3>
        <p>We opened Google sign-in in your browser. Choose your account there, then come back. This window signs in by itself.</p>
        {slow && <small>Nothing opened? Use the button below.</small>}
        <div>
          <button type="button" className="primary" onClick={() => window.dispatchEvent(new Event('amiko:desktop-reopen'))}>Open browser again</button>
          <button type="button" onClick={() => window.dispatchEvent(new Event('amiko:desktop-cancel'))}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

export default DesktopWaitCard
