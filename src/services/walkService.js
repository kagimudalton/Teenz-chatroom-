import { collection, doc, addDoc, updateDoc, onSnapshot, serverTimestamp, deleteDoc } from 'firebase/firestore'
import { db } from './firebase.js'
import { startWalkTracking } from './nativeNotify.js'

const KEY = 'teenz_active_walk'
let watchId = null
let wake = null
let lastWrite = 0
let stopNative = null
let tracking = false
export const isTracking = () => tracking

export const activeWalkId = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }
const setActive = (id) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY) } catch { /* ignore */ } window.dispatchEvent(new Event('teenz-walk')) }

const getPosition = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('This phone cannot share location.'))
  navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(e.code === 1 ? 'Location is blocked. Allow location for Amiko in your phone settings, then try again.' : 'Could not find your location. Go outside or turn on GPS, then try again.')), { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 })
})

const push = (id, pos) => {
  if (pos && !pos.coords && pos.lat != null) pos = { coords: { latitude: pos.lat, longitude: pos.lng, accuracy: pos.acc } } // from the phone's own tracker
  const now = Date.now()
  if (now - lastWrite < 15000) return // one update every ~15 seconds is plenty and saves battery
  lastWrite = now
  updateDoc(doc(db, 'walks', id), { lastLoc: { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0), at: now } }).catch(() => {})
}

export const startTracking = async (id, who = 'your friend') => {
  stopTracking(true)
  tracking = true
  // phone app: Android's own tracker keeps going with the app in the background
  const st = await startWalkTracking(who, (p) => push(id, p))
  if (st && !tracking) { Promise.resolve(st()).catch(() => {}); return } // the walk ended while this was starting
  stopNative = st
  if (stopNative) return
  if (!navigator.geolocation) return
  watchId = navigator.geolocation.watchPosition((p) => push(id, p), () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 })
  try { wake = await navigator.wakeLock?.request('screen') } catch { wake = null } // best effort: keeps the screen on so tracking is not paused
}
export const stopTracking = (keepActive = false) => {
  tracking = false
  if (stopNative) { const st = stopNative; stopNative = null; Promise.resolve(st()).catch(() => {}) }
  if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null }
  try { wake?.release() } catch { /* ignore */ }
  wake = null
  if (!keepActive) setActive('')
}

/** Starts a walk: checks location works, creates the shared record, starts tracking. */
export const startWalk = async ({ ownerId, watcherId, minutes, note, who }) => {
  const pos = await getPosition()
  const ref = await addDoc(collection(db, 'walks'), {
    ownerId, watcherId, note: String(note || '').slice(0, 80), status: 'active',
    startedAt: Date.now(), dueAt: Date.now() + minutes * 60000, createdAt: serverTimestamp(),
    lastLoc: { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0), at: Date.now() },
  })
  setActive(ref.id)
  startTracking(ref.id, who)
  return ref.id
}

/** Arrived safe: ends sharing and deletes the position. */
export const finishWalk = async (id, status = 'arrived') => {
  stopTracking()
  try { await updateDoc(doc(db, 'walks', id), { status, endedAt: Date.now(), lastLoc: null }) } catch { /* ignore */ }
}
export const extendWalk = (id, dueAt, minutes) => updateDoc(doc(db, 'walks', id), { dueAt: Math.max(dueAt, Date.now()) + minutes * 60000 })
export const subscribeWalk = (id, cb) => onSnapshot(doc(db, 'walks', id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null))
export const removeWalk = (id) => deleteDoc(doc(db, 'walks', id)).catch(() => {})
