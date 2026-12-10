import { doc, setDoc } from 'firebase/firestore'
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
