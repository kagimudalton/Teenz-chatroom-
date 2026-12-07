import { doc, setDoc } from 'firebase/firestore'
import { db } from './firebase.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'
import { exportForNative, setPeerKeyHook } from './e2eeService.js'

/** Phone app: lets Android unlock chat notifications by itself while the app is closed. Falls back quietly (generic notification) if anything is missing. */
export const startNativeNotify = async (uid) => {
  if (!isNativeApp() || !uid) return
  let ok = false
  try {
    const P = getNativePlugin('NotifyKeys')
    const k = P && await exportForNative(uid)
    if (k) {
      await P.setKeys(k)
      setPeerKeyHook((peer, deviceId, jwk) => { P.rememberPeer({ uid: peer, deviceId, x: jwk.x, y: jwk.y }).catch(() => {}) })
      ok = true
    }
  } catch (e) { console.warn('Native notification keys not set', e) }
  try { await setDoc(doc(db, 'users', uid), { nativeNotify: ok }, { merge: true }) } catch { /* ignore */ }
}

export const stopNativeNotify = async () => {
  try { await getNativePlugin('NotifyKeys')?.clear() } catch { /* ignore */ }
}
