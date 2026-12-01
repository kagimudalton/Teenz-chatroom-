import { auth } from './firebase.js'
import { isNativeApp } from '../utils/platform.js'

const API_BASE = import.meta.env.VITE_PUSH_API_BASE || (isNativeApp() ? 'https://teenz-chatroom.vercel.app' : '')

const call = async (payload) => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${API_BASE}/api/announce`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}

/** { admin, users } — admin is only true for the developer account(s). */
export const checkAnnouncer = () => call({ check: true })
export const sendAnnouncement = (text) => call({ text })
