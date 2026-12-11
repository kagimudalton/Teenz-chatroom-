import { doc, setDoc, arrayUnion, arrayRemove } from 'firebase/firestore'
import { db, auth } from './firebase.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'

import { apiBase } from '../utils/apiBase.js'
let currentToken = null

const plugin = () => getNativePlugin('PushNotifications')

/** Native app only: ask permission, get this phone's FCM token and save it on the user's profile. */
export const registerPush = async (uid, onOpen) => {
  if (!isNativeApp()) return 'Notifications from the app only work in the installed phone app.'
  const p = plugin()
  if (!p) return 'Push piece is missing from this build of the app.'
  let step = 'start'
  try {
    step = 'permission check'
    let perm = await p.checkPermissions()
    if (perm.receive !== 'granted') { step = 'permission request'; perm = await p.requestPermissions() }
    if (perm.receive !== 'granted') return 'Notifications are blocked. Turn them on in Android Settings > Apps > Teenz Chat > Notifications.'
    step = 'channels'
    await p.createChannel({ id: 'messages', name: 'Messages', importance: 4, sound: 'default', vibration: true })
    await p.createChannel({ id: 'calls', name: 'Calls', importance: 5, sound: 'default', vibration: true, visibility: 1 })
    step = 'listeners'
    await p.removeAllListeners()
    const done = new Promise((resolve) => {
      p.addListener('registration', async (t) => {
        currentToken = t.value
        try {
          await setDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(t.value) }, { merge: true })
          resolve('ok')
        } catch (e) { resolve('Could not save the phone address: ' + (e.code || e.message)) }
      })
      p.addListener('registrationError', (e) => resolve('Google refused to register this phone: ' + (e?.error || JSON.stringify(e))))
      setTimeout(() => resolve('Timed out waiting for Google to give this phone an address.'), 20000)
    })
    await p.addListener('pushNotificationActionPerformed', (a) => onOpen?.(a?.notification?.data || {}))
    step = 'register'
    await p.register()
    return await done
  } catch (e) {
    return `Failed at "${step}": ${e?.message || e?.code || JSON.stringify(e)}`
  }
}

export const unregisterPush = async (uid) => {
  if (!currentToken || !uid) return
  try { await setDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(currentToken) }, { merge: true }) } catch { /* ignore */ }
}

/** Sends a test notification to my own phone(s) and tells me what happened. */
export const sendTestPush = async () => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${apiBase()}/api/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ type: 'test' }) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}

/** Ask the server to push an alert to the receiver. Never blocks or breaks sending. */
const remember = (msg) => { try { localStorage.setItem('teenz_push_last', JSON.stringify({ at: Date.now(), msg })) } catch { /* ignore */ } }
export const lastPushProblem = () => { try { return JSON.parse(localStorage.getItem('teenz_push_last') || 'null') } catch { return null } }
export const notifyPush = (payload) => {
  const user = auth.currentUser
  if (!user) return
  user.getIdToken().then((t) => fetch(`${apiBase()}/api/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
    body: JSON.stringify(payload),
  })).then(async (res) => {
    if (!res) return
    const d = await res.json().catch(() => ({}))
    if (!res.ok) remember(`Server said ${res.status}: ${d.error || ''}`)
    else if (d.problem) remember(d.problem)
    else try { localStorage.removeItem('teenz_push_last') } catch { /* ignore */ }
  }).catch((e) => remember(`Could not reach the server (${e?.message || 'network'})`))
}
