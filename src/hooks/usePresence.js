import { useEffect } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { setOnlineStatus } from '../services/userService.js'

// Keeps "online" honest: online while the app is on screen (heartbeat every minute), offline when it is hidden or closed.
export const usePresence = () => {
  const { user } = useAuth()
  useEffect(() => {
    if (!user) return
    const visible = () => document.visibilityState === 'visible'
    const set = (on) => setOnlineStatus(user.uid, on)
    set(visible())
    const heartbeat = setInterval(() => { if (visible()) set(true) }, 60000)
    const onVis = () => set(visible())
    const onHide = () => set(false)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onHide)
    return () => {
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onHide)
    }
  }, [user])
}
