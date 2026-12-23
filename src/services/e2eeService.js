import { getBlob, putBlob } from './blobStore.js'
import { collection, doc, getDoc, getDocs, setDoc, query, orderBy, limit, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase.js'
import * as C from './e2eeCore.js'
import { uploadEncryptedBlob, unwrapPng } from './cloudinaryService.js'

// ---- this device's keys live in the browser's IndexedDB, never on our server ----
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('teenz-e2ee', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('keys')
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
})
const idbGet = async (k) => { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction('keys').objectStore('keys').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) }) }
const idbSet = async (k, v) => { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction('keys', 'readwrite').objectStore('keys').put(v, k); q.onsuccess = () => res(); q.onerror = () => rej(q.error) }) }

const localCache = new Map() // uid -> { deviceId, privateKey, publicJwk }
const deviceLabel = () => { const u = navigator.userAgent; return /Electron/i.test(u) ? 'Windows app' : /Android/i.test(u) ? 'Android' : /iPhone|iPad/i.test(u) ? 'iPhone' : 'Web browser' }

const publish = async (uid, dev, isNew) => {
  const ref = doc(db, 'users', uid, 'devices', dev.deviceId)
  await setDoc(ref, { publicKey: dev.publicJwk, name: deviceLabel(), lastSeen: serverTimestamp(), ...(isNew ? { createdAt: serverTimestamp() } : {}) }, { merge: true })
}

const createDevice = async (uid) => {
  const kp = await C.newDeviceKeys()
  const dev = { deviceId: crypto.randomUUID(), privateKey: kp.privateKey, publicJwk: await C.exportJwk(kp.publicKey) }
  await idbSet(`device:${uid}`, dev)
  localCache.set(uid, dev)
  await publish(uid, dev, true)
  return dev
}

const waiters = new Map()
const waitForLocal = (uid) => {
  if (!waiters.has(uid)) {
    waiters.set(uid, new Promise((resolve) => {
      let tries = 0
      const tick = async () => {
        const d = await getLocal(uid).catch(() => null)
        if (d || ++tries > 24) { waiters.delete(uid); resolve(d || null) } else setTimeout(tick, 250)
      }
      tick()
    }))
  }
  return waiters.get(uid)
}
const localOrWait = async (uid) => (await getLocal(uid)) || (await waitForLocal(uid))

const getLocal = async (uid) => {
  if (localCache.has(uid)) return localCache.get(uid)
  const d = await idbGet(`device:${uid}`)
  if (d) localCache.set(uid, d)
  return d || null
}

/** Run when the app opens. 'ready' = good to go. 'restore-available' = no keys on this phone but a backup exists: ask the user. */
export const initE2EE = async (uid) => {
  const dev = await getLocal(uid)
  if (dev) { await publish(uid, dev, false); return { status: 'ready' } }
  const b = await getDoc(doc(db, 'users', uid, 'keyBackup', 'main'))
  if (b.exists()) return { status: 'restore-available' }
  await createDevice(uid)
  return { status: 'ready' }
}
export const startFresh = (uid) => createDevice(uid)

export const restoreFromBackup = async (uid, password) => {
  const b = await getDoc(doc(db, 'users', uid, 'keyBackup', 'main'))
  if (!b.exists()) throw new Error('No backup found')
  const data = await C.unlockBackup(b.data(), password)
  const dev = { deviceId: data.deviceId, privateKey: await C.importPrivate(data.privateJwk), publicJwk: data.publicJwk }
  await idbSet(`device:${uid}`, dev)
  localCache.set(uid, dev)
  await publish(uid, dev, false)
}

export const hasBackup = async (uid) => {
  const b = await getDoc(doc(db, 'users', uid, 'keyBackup', 'main'))
  return b.exists() ? (b.data().savedAt?.toDate?.() || true) : null
}

export const createBackup = async (uid, password) => {
  const dev = await getLocal(uid)
  if (!dev) throw new Error('Private chats are not set up on this device yet')
  const locked = await C.lockBackup({ deviceId: dev.deviceId, privateJwk: await C.exportJwk(dev.privateKey), publicJwk: dev.publicJwk }, password)
  await setDoc(doc(db, 'users', uid, 'keyBackup', 'main'), { ...locked, savedAt: serverTimestamp() })
}

// ---- other people's devices ----
const devCache = new Map()
export const getDevices = async (uid, force = false) => {
  const c = devCache.get(uid)
  if (!force && c && Date.now() - c.t < 30000) return c.list
  const snap = await getDocs(query(collection(db, 'users', uid, 'devices'), orderBy('lastSeen', 'desc'), limit(5)))
  // an empty answer taken from the phone's saved copy (offline) proves nothing: never treat it as "this person has no keys"
  if (snap.empty && snap.metadata.fromCache) throw new Error('KEYS_UNAVAILABLE')
  const list = snap.docs.map((d) => ({ deviceId: d.id, publicKey: d.data().publicKey, name: d.data().name }))
  devCache.set(uid, { t: Date.now(), list })
  return list
}
const pubCache = new Map()
let peerKeyHook = null
/** the phone app registers a function here so the notification service learns the keys of people we chat with */
export const setPeerKeyHook = (fn) => { peerKeyHook = fn }
const getDevicePublic = async (uid, deviceId) => {
  const k = `${uid}/${deviceId}`
  if (pubCache.has(k)) return pubCache.get(k)
  const s = await getDoc(doc(db, 'users', uid, 'devices', deviceId))
  if (!s.exists()) throw new Error('unknown-device')
  pubCache.set(k, s.data().publicKey)
  try { peerKeyHook?.(uid, deviceId, s.data().publicKey) } catch { /* ignore */ }
  return s.data().publicKey
}

/** phone app only: this device's key, handed to Android's secure keystore so notifications can be unlocked while the app is closed */
export const exportForNative = async (uid) => {
  const d = await getLocal(uid)
  if (!d) return null
  const j = await C.exportJwk(d.privateKey)
  return { uid, deviceId: d.deviceId, d: j.d, x: j.x, y: j.y }
}

export const PEER_NO_E2EE = 'PEER_NO_E2EE'

// Roll-out window: until this date, a message to someone who has not updated yet is sent WITHOUT encryption and is clearly marked.
// After it, such messages are blocked again (the strict rule). Change this one date to end the window sooner or later.
export const PLAIN_FALLBACK_UNTIL = Date.UTC(2027, 0, 31)
export const plainFallbackAllowed = () => Date.now() < PLAIN_FALLBACK_UNTIL
// What an old version of the app shows in place of a private message it cannot open (new versions ignore it)
export const ENC_STUB = '🔒 Private message. Update the Teenz app to read it.'
export const peerHasKeys = async (uid) => (await getDevices(uid)).length > 0

/** Lock a payload for the other person and for all of my own devices. */
export const encryptForPeer = async (conversationId, myUid, peerUid, payload) => {
  const me = await localOrWait(myUid)
  if (!me) throw new Error('SELF_NOT_READY')
  const [peers, mine] = await Promise.all([getDevices(peerUid), getDevices(myUid)])
  if (!peers.length) throw new Error(PEER_NO_E2EE)
  const targets = new Map()
  ;[...peers, ...mine].forEach((d) => targets.set(d.deviceId, d))
  targets.set(me.deviceId, { deviceId: me.deviceId, publicKey: me.publicJwk })
  return C.encryptPayload({ payload, aad: `${conversationId}|${myUid}`, myDeviceId: me.deviceId, myPrivate: me.privateKey, targets: [...targets.values()] })
}

export const GROUP_NO_E2EE = 'GROUP_NO_E2EE'

/** Lock a payload for every device of every group member. Returns { enc, missing } where missing = members who have not updated yet (they see an 'update the app' note). */
export const encryptForGroup = async (groupId, myUid, memberUids, payload) => {
  const me = await localOrWait(myUid)
  if (!me) throw new Error('SELF_NOT_READY')
  const ids = [...new Set([...memberUids, myUid])]
  const lists = await Promise.all(ids.map((u) => getDevices(u)))
  const missing = ids.filter((u, i) => u !== myUid && !lists[i].length) // members who have not updated: they cannot read it yet
  const targets = new Map()
  lists.flat().forEach((d) => targets.set(d.deviceId, d))
  targets.set(me.deviceId, { deviceId: me.deviceId, publicKey: me.publicJwk })
  const enc = await C.encryptPayload({ payload, aad: `${groupId}|${myUid}`, myDeviceId: me.deviceId, myPrivate: me.privateKey, targets: [...targets.values()] })
  return { enc, missing }
}

export const readPayload = async (msg, viewerUid) => {
  const me = await localOrWait(viewerUid)
  if (!me) throw new Error('SELF_NOT_READY')
  const senderPublic = msg.enc.from === me.deviceId ? me.publicJwk : await getDevicePublic(msg.senderId, msg.enc.from)
  return C.decryptPayload({ enc: msg.enc, aad: `${msg.conversationId || msg.groupId}|${msg.senderId}`, myDeviceId: me.deviceId, myPrivate: me.privateKey, senderPublic })
}

// ---- private files ----
const mediaUrls = new Map()   // message id -> blob: address we can show
const mediaJobs = new Map()   // message id -> download in progress
export const seedMedia = (id, url) => mediaUrls.set(id, url)

/** Locks a file and uploads the scrambled pieces. Returns what the receiver needs to open it (kept inside the encrypted message). */
export const encryptAndUploadFile = async (file, onProgress) => {
  const f = await C.encryptFile(file)
  const urls = []
  for (let i = 0; i < f.parts.length; i++) {
    urls.push(await uploadEncryptedBlob(f.parts[i], onProgress ? (r) => onProgress(Math.round(((i + r) / f.parts.length) * 100)) : null))
  }
  return { key: f.key, ivs: f.ivs, urls, size: f.size, mime: f.mime }
}

/** Downloads and unlocks a private file. Returns a blob: address for <img>, <video>, <audio>. */
export const loadMedia = (msg) => {
  const id = msg.id || msg.messageId
  if (mediaUrls.has(id)) return Promise.resolve(mediaUrls.get(id))
  if (mediaJobs.has(id)) return mediaJobs.get(id)
  const job = (async () => {
    // already opened once on this phone: use the saved copy (works with no internet)
    try { const saved = await getBlob(`d:enc:${id}`); if (saved?.blob) { const u = URL.createObjectURL(saved.blob); mediaUrls.set(id, u); return u } } catch { /* ignore */ }
    const buffers = []
    for (const u of msg.media.urls) {
      const r = await fetch(u)
      if (!r.ok) throw new Error('download-failed')
      buffers.push(unwrapPng(await r.arrayBuffer()))
    }
    const blob = await C.decryptFile(msg.media, buffers)
    if (!msg.viewOnce && blob.size <= 40 * 1024 * 1024) putBlob(`d:enc:${id}`, blob, { kind: 'chat' })
    const url = URL.createObjectURL(blob)
    mediaUrls.set(id, url)
    return url
  })().finally(() => mediaJobs.delete(id))
  mediaJobs.set(id, job)
  return job
}

/** Turns a stored message into one the screen can show. Plain (older) messages pass through. */
export const decryptMessage = async (msg, viewerUid) => {
  if (!msg.enc) return msg
  try {
    const p = await readPayload(msg, viewerUid)
    const out = { ...msg, text: p.text ?? null, replyTo: msg.replyTo ? { ...msg.replyTo, text: p.replyText ?? null } : null, encrypted: true }
    if (p.stickerId) out.stickerId = p.stickerId
    if (p.media) { out.media = p.media; out.mediaURL = mediaUrls.get(msg.id) || null }
    return out
  } catch {
    return { ...msg, text: "🔒 This message can't be opened on this device", encrypted: true, undecryptable: true }
  }
}

// ---- verification ----
export const getSafetyNumber = async (myUid, peerUid) => {
  const [a, b] = await Promise.all([getDevices(myUid, true), getDevices(peerUid, true)])
  const fa = await Promise.all(a.map((d) => C.fingerprint(d.publicKey)))
  const fb = await Promise.all(b.map((d) => C.fingerprint(d.publicKey)))
  return C.safetyNumber(fa, fb)
}

/** True when the other person has a device we have not seen before (new phone, reinstall...). */
export const peerDevicesChanged = async (peerUid) => {
  const key = `teenz_known_dev_${peerUid}`
  const now = (await getDevices(peerUid, true)).map((d) => d.deviceId)
  let known = null
  try { known = JSON.parse(localStorage.getItem(key) || 'null') } catch { /* ignore */ }
  try { localStorage.setItem(key, JSON.stringify([...new Set([...(known || []), ...now])])) } catch { /* ignore */ }
  if (!known) return false
  return now.some((id) => !known.includes(id))
}
