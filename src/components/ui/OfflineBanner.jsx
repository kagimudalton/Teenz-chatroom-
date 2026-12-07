import { useEffect, useState } from 'react'

/** Thin bar shown while there is no internet. Everything saved on the phone still opens. */
const OfflineBanner = () => {
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false)
  useEffect(() => {
    const off = () => setOffline(true)
    const on = () => setOffline(false)
    window.addEventListener('offline', off)
    window.addEventListener('online', on)
    return () => { window.removeEventListener('offline', off); window.removeEventListener('online', on) }
  }, [])
  if (!offline) return null
  return <div className="offline-banner" role="status">You're offline. Showing saved chats. Messages you send will go out when you're back online.</div>
}

export default OfflineBanner
