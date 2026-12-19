import { doc, setDoc, collection, getDocs } from 'firebase/firestore'
import { db } from './firebase.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'
import { exportForNative, setPeerKeyHook } from './e2eeService.js'

/**
 * Phone app: tells the server what this build can do and gives Android what it needs.
 *  - nativeRing: this build can ring for calls while the app is closed (full screen)
 *  - nativeNotify: this build can unlock chat notifications by itself (needs this phone's chat key)
 * Falls back quietly (normal notifications) if anything is missing.
 */
export const startNativeNotify = async (uid) => {
  if (!isNativeApp() || !uid) return
  let ring = false
  let text = false
  const P = getNativePlugin('NotifyKeys')
  try { if (P) { await P.ping(); ring = true } } catch { /* this build has no notification module */ }
  if (ring) {
    try {
      const k = await exportForNative(uid)
      if (k) {
        await P.setKeys(k)
        setPeerKeyHook((peer, deviceId, jwk) => { P.rememberPeer({ uid: peer, deviceId, x: jwk.x, y: jwk.y }).catch(() => {}) })
        text = true
      }
    } catch (e) { console.warn('Native notification keys not set', e) }
  }
  try { P?.watchNetwork?.().catch(() => {}); P?.setNetNotice?.({ on: getNetNotice() }).catch(() => {}); P?.setNotifyPreview?.({ on: getNotifyPreview() }).catch(() => {}) } catch { /* old build */ }
  try { await setDoc(doc(db, 'users', uid), { nativeNotify: text, nativeRing: ring }, { merge: true }) } catch { /* ignore */ }
}

export const stopNativeNotify = async () => {
  try { await getNativePlugin('NotifyKeys')?.clear() } catch { /* ignore */ }
}

/** the call screen is showing: stop Android's own ringing so only one ring plays */
export const cancelNativeRing = () => {
  try { Promise.resolve(getNativePlugin('NotifyKeys')?.cancelCall?.()).catch(() => {}) } catch { /* ignore */ }
}

/** Phone app: blocks screenshots and screen recording while a view-once item is open. Returns false where the phone can't (web, old build). */
export const setScreenSecure = async (on) => {
  try { const P = getNativePlugin('NotifyKeys'); if (!P?.secure) return false; await P.secure({ on: !!on }); return true } catch { return false }
}

// ---- alarms that wake a closed / locked phone (reminders and time capsules) ----
export const alarmId = (key) => { let h = 7; for (let i = 0; i < String(key).length; i++) h = (Math.imul(h, 31) + String(key).charCodeAt(i)) | 0; return 8000 + (Math.abs(h) % 1000000) }
export const scheduleNativeAlarm = async (key, at, title, body) => {
  try { const P = getNativePlugin('NotifyKeys'); if (!P?.scheduleAlarm) return false; await P.scheduleAlarm({ id: alarmId(key), at, title, body: body || '' }); return true } catch { return false }
}
export const cancelNativeAlarm = async (key) => {
  try { await getNativePlugin('NotifyKeys')?.cancelAlarm?.({ id: alarmId(key) }) } catch { /* ignore */ }
}

export const alarmPermissions = async () => {
  try { const P = getNativePlugin('NotifyKeys'); if (!P?.alarmStatus) return null; return await P.alarmStatus() } catch { return null }
}
export const openAlarmSettings = async (kind) => { try { await getNativePlugin('NotifyKeys')?.openAlarmSettings?.({ kind }) } catch { /* ignore */ } }
const NEED = { notifications: 'show notifications', exact: 'ring at the exact time', fullscreen: 'light up the screen when the phone is locked' }
/** Phone app: before the first reminder or capsule, explains what is missing and opens that settings page. Never blocks the feature. */
export const ensureAlarmPermissions = async () => {
  const p = await alarmPermissions()
  if (!p) return true
  const missing = ['notifications', 'exact', 'fullscreen'].filter((k) => p[k] === false)
  if (!missing.length) return true
  const ok = window.confirm(`To wake your phone on time, Amiko needs permission to: ${missing.map((k) => NEED[k]).join(', ')}.\n\nOpen the settings page now?`)
  if (ok) await openAlarmSettings(missing[0])
  return false
}

/** the id of a call declined from the notification while the app was closed (or '') */
export const takeDeclinedCall = async () => {
  try { const r = await getNativePlugin('NotifyKeys')?.takeDeclinedCall?.(); return r?.callId || '' } catch { return '' }
}

export const lastUnlock = async () => {
  try { const r = await getNativePlugin('NotifyKeys')?.lastUnlock?.(); return r?.reason || '' } catch { return '' }
}

/** Phone app: hand Android the chat keys of everyone I talk to, so message alerts can show the real text even before I open that chat. */
const warmed = new Set()
export const rememberPeersOf = async (uids) => {
  const P = getNativePlugin('NotifyKeys')
  if (!isNativeApp() || !P?.rememberPeer) return
  for (const peer of uids || []) {
    if (!peer || warmed.has(peer)) continue
    warmed.add(peer)
    try {
      const snap = await getDocs(collection(db, 'users', peer, 'devices'))
      for (const d of snap.docs) {
        const k = d.data().publicKey
        if (k?.x && k?.y) await P.rememberPeer({ uid: peer, deviceId: d.id, x: k.x, y: k.y }).catch(() => {})
      }
    } catch { warmed.delete(peer) /* try again next time */ }
  }
}

/** Safe walk, phone app: keep tracking while Amiko is in the background. Returns a stop function, or null where the phone can't. */
export const startWalkTracking = async (who, onPosition) => {
  const P = getNativePlugin('NotifyKeys')
  if (!isNativeApp() || !P?.startWalkService || !P?.addListener) return null
  try {
    const handle = await P.addListener('walkLocation', (p) => { try { onPosition(p) } catch { /* ignore */ } })
    await P.startWalkService({ who })
    return async () => { try { await handle?.remove?.() } catch { /* ignore */ } try { await P.stopWalkService() } catch { /* ignore */ } }
  } catch { return null }
}

/** "Checking for new messages…" notification when the phone reconnects while Amiko is closed. On by default. */
export const getNetNotice = () => { try { return localStorage.getItem('teenz_net_notice') !== '0' } catch { return true } }
export const setNetNotice = async (on) => {
  try { localStorage.setItem('teenz_net_notice', on ? '1' : '0') } catch { /* ignore */ }
  try { await getNativePlugin('NotifyKeys')?.setNetNotice?.({ on }) } catch { /* old build */ }
}

/** Show the message text inside alerts. Off = alerts only say "New message". On by default. */
export const getNotifyPreview = () => { try { return localStorage.getItem('teenz_notify_preview') !== '0' } catch { return true } }
export const setNotifyPreview = async (on) => {
  try { localStorage.setItem('teenz_notify_preview', on ? '1' : '0') } catch { /* ignore */ }
  try { await getNativePlugin('NotifyKeys')?.setNotifyPreview?.({ on }) } catch { /* old build */ }
}

/** Phone app: pick a song as the ring for calls while Amiko is closed. Returns { name } or null if cancelled. */
export const pickNativeRingtone = async () => {
  const P = getNativePlugin('NotifyKeys')
  if (!P?.pickRingtone) throw new Error('This build of the app cannot do that yet. Update the app first.')
  try { return await P.pickRingtone() } catch (e) { if (/cancel/i.test(e?.message || '')) return null; throw new Error(/too-big/.test(e?.message || '') ? 'That file is too big (max 25 MB)' : 'Could not use that file') }
}
export const setNativeRingtoneMode = (mode) => { try { Promise.resolve(getNativePlugin('NotifyKeys')?.setCallRingtone?.({ mode })).catch(() => {}) } catch { /* ignore */ } }
export const getNativeRingtone = async () => { try { return (await getNativePlugin('NotifyKeys')?.getCallRingtone?.()) || { mode: 'default', name: '' } } catch { return { mode: 'default', name: '' } } }
