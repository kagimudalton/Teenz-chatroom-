// Locked chats: hidden from the main list on THIS phone until you enter your PIN.
// It is a privacy screen (like a folder behind a PIN), not extra encryption: the chat itself is protected as always.
const lk = (uid) => `teenz_locked_${uid}`
const pk = (uid) => `teenz_pin_${uid}`
const tries = (uid) => `teenz_pin_tries_${uid}`
const b64 = (u8) => btoa(String.fromCharCode(...u8))
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export const getLocked = (uid) => { try { return new Set(JSON.parse(localStorage.getItem(lk(uid)) || '[]')) } catch { return new Set() } }
const saveLocked = (uid, set) => { try { localStorage.setItem(lk(uid), JSON.stringify([...set])) } catch { /* ignore */ } window.dispatchEvent(new Event('teenz-locks')) }
export const lockChat = (uid, id) => { const s = getLocked(uid); s.add(id); saveLocked(uid, s) }
export const unlockChat = (uid, id) => { const s = getLocked(uid); s.delete(id); saveLocked(uid, s) }
export const clearAllLocks = (uid) => { try { localStorage.removeItem(lk(uid)); localStorage.removeItem(pk(uid)); localStorage.removeItem(tries(uid)) } catch { /* ignore */ } window.dispatchEvent(new Event('teenz-locks')) }
export const hasPin = (uid) => { try { return !!localStorage.getItem(pk(uid)) } catch { return false } }

const derive = async (pin, salt) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256))
}
export const setPin = async (uid, pin) => {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  localStorage.setItem(pk(uid), JSON.stringify({ s: b64(salt), h: b64(await derive(pin, salt)) }))
}
/** returns { ok, wait } : wrong tries slow down (5 wrong in a row = 60 s wait) */
export const checkPin = async (uid, pin) => {
  let t = { n: 0, until: 0 }
  try { t = JSON.parse(localStorage.getItem(tries(uid)) || '{"n":0,"until":0}') } catch { /* ignore */ }
  if (t.until > Date.now()) return { ok: false, wait: Math.ceil((t.until - Date.now()) / 1000) }
  let rec
  try { rec = JSON.parse(localStorage.getItem(pk(uid))) } catch { return { ok: false } }
  if (!rec) return { ok: false }
  const h = b64(await derive(pin, unb64(rec.s)))
  if (h === rec.h) { localStorage.removeItem(tries(uid)); return { ok: true } }
  t.n += 1
  if (t.n >= 5) { t.until = Date.now() + 60000; t.n = 0 }
  localStorage.setItem(tries(uid), JSON.stringify(t))
  return { ok: false, wait: t.until > Date.now() ? 60 : 0 }
}
