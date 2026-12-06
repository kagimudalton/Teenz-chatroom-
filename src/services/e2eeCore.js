// Teenz end-to-end encryption: the pure cryptography (no network, no storage). Standard Web Crypto only.
//
// How it works:
//  - Every device makes its own ECDH P-256 key pair. The public half is published, the private half never leaves the device.
//  - Each message gets a fresh random AES-256-GCM key. The message text is locked with it.
//  - That message key is wrapped separately for every device of the receiver and of the sender
//    (wrap key = ECDH(my private, their public) -> HKDF -> AES-GCM). Only those devices can unwrap it.
const subtle = globalThis.crypto.subtle
const te = new TextEncoder()
const td = new TextDecoder()

export const b64 = (buf) => {
  const bytes = new Uint8Array(buf); let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0))
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))
const ECDH = { name: 'ECDH', namedCurve: 'P-256' }

export const newDeviceKeys = () => subtle.generateKey(ECDH, true, ['deriveBits'])
export const exportJwk = (key) => subtle.exportKey('jwk', key)
export const importPublic = (jwk) => subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true }, ECDH, true, [])
export const importPrivate = (jwk) => subtle.importKey('jwk', jwk, ECDH, true, ['deriveBits'])

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
/** Short fingerprint of a device's public key (used for the safety number). */
export const fingerprint = async (jwk) => hex(await subtle.digest('SHA-256', te.encode(`${jwk.x}.${jwk.y}`)))

const wrapKeyCache = new Map()
const wrapKey = async (myPriv, myId, theirPubJwk, theirId) => {
  const ck = `${myId}>${theirId}|${theirPubJwk.x}.${theirPubJwk.y}`
  if (wrapKeyCache.has(ck)) return wrapKeyCache.get(ck)
  const theirPub = await importPublic(theirPubJwk)
  const bits = await subtle.deriveBits({ name: 'ECDH', public: theirPub }, myPriv, 256)
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  const k = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('teenz-e2ee-wrap-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  wrapKeyCache.set(ck, k)
  return k
}

/** Lock a JSON payload for a list of target devices [{deviceId, publicKey(jwk)}]. */
export const encryptPayload = async ({ payload, aad, myDeviceId, myPrivate, targets }) => {
  const cek = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = rand(12)
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, cek, te.encode(JSON.stringify(payload)))
  const raw = await subtle.exportKey('raw', cek)
  const keys = {}
  for (const t of targets) {
    const wk = await wrapKey(myPrivate, myDeviceId, t.publicKey, t.deviceId)
    const wiv = rand(12)
    const w = await subtle.encrypt({ name: 'AES-GCM', iv: wiv, additionalData: te.encode(`${myDeviceId}|${t.deviceId}`) }, wk, raw)
    keys[t.deviceId] = { iv: b64(wiv), w: b64(w) }
  }
  return { v: 1, from: myDeviceId, iv: b64(iv), ct: b64(ct), keys }
}

/** Unlock a message on this device. Throws 'no-key' if it was not sent to this device. */
export const decryptPayload = async ({ enc, aad, myDeviceId, myPrivate, senderPublic }) => {
  const entry = enc?.keys?.[myDeviceId]
  if (!entry) throw new Error('no-key')
  const wk = await wrapKey(myPrivate, myDeviceId, senderPublic, enc.from)
  const raw = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(entry.iv), additionalData: te.encode(`${enc.from}|${myDeviceId}`) }, wk, unb64(entry.w))
  const cek = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv), additionalData: te.encode(aad) }, cek, unb64(enc.ct))
  return JSON.parse(td.decode(plain))
}

// ---- optional chat-key backup, locked with the user's own password ----
const ITER = 600000
const pwKey = async (password, salt) => {
  const base = await subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export const lockBackup = async ({ deviceId, privateJwk, publicJwk }, password) => {
  const salt = rand(16), iv = rand(12)
  const k = await pwKey(password, salt)
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify({ deviceId, privateJwk, publicJwk })))
  return { v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) }
}
export const unlockBackup = async (backup, password) => {
  const k = await pwKey(password, unb64(backup.salt))
  try {
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(backup.iv) }, k, unb64(backup.ct))
    return JSON.parse(td.decode(plain))
  } catch { throw new Error('wrong-password') }
}

/** 12 groups of 5 digits both people can compare. Same result on both phones. */
export const safetyNumber = async (fingerprintsA, fingerprintsB) => {
  const all = [...fingerprintsA, ...fingerprintsB].sort().join('|')
  const h = new Uint8Array(await subtle.digest('SHA-512', te.encode(all)))
  const groups = []
  for (let i = 0; i < 12; i++) {
    const n = ((h[i * 4] << 24) | (h[i * 4 + 1] << 16) | (h[i * 4 + 2] << 8) | h[i * 4 + 3]) >>> 0
    groups.push(String(n % 100000).padStart(5, '0'))
  }
  return groups
}

// ---- photos, videos, voice notes: the file is locked in 8 MB pieces with its own random key ----
const CHUNK = 8 * 1024 * 1024
export const encryptFile = async (blob) => {
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const n = Math.max(1, Math.ceil(blob.size / CHUNK))
  const parts = [], ivs = []
  for (let i = 0; i < n; i++) {
    const plain = await blob.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer()
    const iv = rand(12)
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`teenz-media|${i}|${n}`) }, key, plain)
    parts.push(new Blob([ct])); ivs.push(b64(iv))
  }
  return { key: b64(await subtle.exportKey('raw', key)), ivs, parts, size: blob.size, mime: blob.type || 'application/octet-stream' }
}

/** buffers = the downloaded locked pieces, in order. Returns the original file as a Blob. */
export const decryptFile = async (media, buffers) => {
  const n = media.ivs.length
  if (buffers.length !== n) throw new Error('missing-part')
  const key = await subtle.importKey('raw', unb64(media.key), 'AES-GCM', false, ['decrypt'])
  const out = []
  for (let i = 0; i < n; i++) out.push(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(media.ivs[i]), additionalData: te.encode(`teenz-media|${i}|${n}`) }, key, buffers[i]))
  return new Blob(out, { type: media.mime })
}
