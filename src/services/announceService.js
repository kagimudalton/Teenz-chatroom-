import { auth } from './firebase.js'
import { isNativeApp } from '../utils/platform.js'

import { apiBase } from '../utils/apiBase.js'

const call = async (payload) => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${apiBase()}/api/announce`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}

/** { admin, users } — admin is only true for the developer account(s). */
export const checkAnnouncer = () => call({ check: true })
/** payload: { text, mediaURL, mediaType, mode: 'message'|'status'|'both', background } */
export const sendAnnouncement = (payload) => call(typeof payload === 'string' ? { text: payload } : payload)
export const setRoomPhoto = (roomId, photoURL) => call({ roomPhoto: { roomId, photoURL } })

// ── Developer moderation (api/admin.js) ──
const admin = async (payload) => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${apiBase()}/api/admin`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}
export const adminReports = () => admin({ action: 'reports' })
export const adminResolveReport = (id, status) => admin({ action: 'resolveReport', id, status })
export const adminFind = (q) => admin({ action: 'find', q })
export const adminBan = (q, reason, uid) => admin({ action: 'ban', q, uid, reason })
export const adminUnban = (q) => admin({ action: 'unban', q })
export const adminMute = (q, hours, uid) => admin({ action: 'mute', q, uid, hours })
export const adminUnmute = (q) => admin({ action: 'unmute', q })
export const adminStats = () => admin({ action: 'stats' })
export const adminCleanup = (apply) => admin({ action: 'cleanup', apply: !!apply })
