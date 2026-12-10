// "Remind me about this message": kept on this phone (private, works offline).
// It pops up while Teenz Chat is open, or the next time you open it.
const key = (uid) => `teenz_reminders_${uid}`
const read = (uid) => { try { return JSON.parse(localStorage.getItem(key(uid)) || '[]') } catch { return [] } }
const write = (uid, list) => { try { localStorage.setItem(key(uid), JSON.stringify(list.slice(-100))) } catch { /* ignore */ } }

const toPhone = (r) => import('./nativeNotify.js').then((m) => m.scheduleNativeAlarm('rem-' + r.id, r.at, '⏰ Reminder', r.preview)).catch(() => {})

export const addReminder = (uid, { at, preview, conversationId }) => {
  const list = read(uid)
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at, preview: String(preview || '').slice(0, 140), conversationId }
  list.push(r)
  write(uid, list)
  toPhone(r) // the phone app wakes the screen at that time, even when closed
}
export const upcomingReminders = (uid) => read(uid).filter((r) => r.at > Date.now())
export const rescheduleAll = (uid) => { upcomingReminders(uid).forEach(toPhone) }
export const dueReminders = (uid) => {
  const now = Date.now()
  const list = read(uid)
  const due = list.filter((r) => r.at <= now)
  if (due.length) write(uid, list.filter((r) => r.at > now))
  return due
}
