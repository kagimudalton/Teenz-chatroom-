import { collection, query, where, getDocs, doc, updateDoc, arrayUnion } from 'firebase/firestore'
import { db, auth } from './firebase.js'
import { isNativeApp } from '../utils/platform.js'

const API_BASE = import.meta.env.VITE_PUSH_API_BASE || (isNativeApp() ? 'https://teenz-chatroom.vercel.app' : '')

/** Ask the server to create the default rooms if they don't exist yet (harmless to repeat). */
export const seedRooms = async () => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${API_BASE}/api/rooms`, { method: 'POST', headers: { Authorization: `Bearer ${t}` } })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || 'Could not set up rooms')
}

export const listRooms = async () => {
  const snap = await getDocs(query(collection(db, 'groups'), where('isPublic', '==', true)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export const joinRoom = async (roomId, uid) => {
  await updateDoc(doc(db, 'groups', roomId), { members: arrayUnion(uid), [`unreadCount.${uid}`]: 0 })
}

/** New users land in Teenz Lounge automatically (once per account, per device). */
export const autoJoinLounge = async (uid) => {
  const key = `teenz_lounge_${uid}`
  try { if (localStorage.getItem(key)) return } catch { /* ignore */ }
  try {
    await seedRooms()
    await joinRoom('lounge', uid)
    try { localStorage.setItem(key, '1') } catch { /* ignore */ }
  } catch { /* try again next time */ }
}
