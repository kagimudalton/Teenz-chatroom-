import { doc, setDoc, arrayUnion, arrayRemove } from 'firebase/firestore'
import { db, auth } from './firebase.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'

const API_BASE = import.meta.env.VITE_PUSH_API_BASE || (isNativeApp() ? 'https://teenz-chatroom.vercel.app' : '')
let currentToken = null

const plugin = () => getNativePlugin('PushNotifications')

/** Native app only: ask permission, get this phone's FCM token and save it on the user's profile. */
export const registerPush = async (uid, onOpen) => {
  const p = plugin()
  if (!isNativeApp() || !p) return
  try {
    let perm = await p.checkPermissions()
    if (perm.receive !== 'granted') perm = await p.requestPermissions()
    if (perm.receive !== 'granted') return
    await p.createChannel({ id: 'messages', name: 'Messages', importance: 4, sound: 'default', vibration: true })
    await p.createChannel({ id: 'calls', name: 'Calls', importance: 5, sound: 'default', vibration: true, visibility: 1 })
    await p.removeAllListeners()
    await p.addListener('registration', async (t) => {
      currentToken = t.value
      await setDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(t.value) }, { merge: true })
    })
    await p.addListener('registrationError', (e) => console.warn('Push registration failed', e))
    await p.addListener('pushNotificationActionPerformed', (a) => onOpen?.(a?.notification?.data || {}))
    await p.register()
  } catch (e) {
    console.warn('Push setup failed', e)
  }
}

export const unregisterPush = async (uid) => {
  if (!currentToken || !uid) return
  try { await setDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(currentToken) }, { merge: true }) } catch { /* ignore */ }
}

/** Ask the server to push an alert to the receiver. Never blocks or breaks sending. */
export const notifyPush = (payload) => {
  const user = auth.currentUser
  if (!user) return
  user.getIdToken().then((t) => fetch(`${API_BASE}/api/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
    body: JSON.stringify(payload),
  })).catch(() => {})
}
