import { useEffect } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { dueReminders, rescheduleAll } from '../services/remindersService.js'

export const useReminders = () => {
  const { user } = useAuth()
  useEffect(() => {
    if (!user) return
    rescheduleAll(user.uid) // alarms are lost if the phone restarted
    const check = () => {
      for (const r of dueReminders(user.uid)) {
        import('../services/nativeNotify.js').then((m) => m.cancelNativeAlarm('rem-' + r.id)).catch(() => {})
        toast(`⏰ ${r.preview || 'Your reminder'}`, { duration: 12000, id: 'rem-' + r.id })
        try { if (window.Notification && Notification.permission === 'granted') new Notification('⏰ Reminder', { body: r.preview || '' }) } catch { /* ignore */ }
      }
    }
    check()
    const t = setInterval(check, 20000)
    return () => clearInterval(t)
  }, [user])
}
