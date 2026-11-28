import { useEffect, useRef } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { subscribeToScheduled, dispatchScheduled } from '../services/scheduledService.js'

// Sends scheduled messages when their time arrives. Runs while the app/tab is open.
export const useScheduledSender = () => {
  const { user } = useAuth()
  const itemsRef = useRef([])
  const busy = useRef(new Set())

  useEffect(() => {
    if (!user) return
    const unsub = subscribeToScheduled(user.uid, (items) => { itemsRef.current = items })
    const tick = () => {
      const now = Date.now()
      itemsRef.current.filter((i) => !i.failed && i.sendAt <= now && !busy.current.has(i.id)).forEach((item) => {
        busy.current.add(item.id)
        dispatchScheduled(user.uid, item).catch((e) => console.warn('Scheduled send failed:', e)).finally(() => busy.current.delete(item.id))
      })
    }
    tick()
    const timer = setInterval(tick, 10000)
    const onVisible = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { unsub(); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [user])
}
