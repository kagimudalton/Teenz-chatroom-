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
