import { readPayload } from './e2eeService.js'

// The chat list and alerts show the newest message. In private chats that message is locked,
// so this phone unlocks its own copy here (and remembers the answer, so it only happens once).
const cache = new Map()
const keyOf = (r) => `${r.id}|${r.at || 0}`
const stub = (t) => typeof t === 'string' && t.startsWith('🔒')

/** r = { id, isGroup, lm (lastMessage), at (millis) }. Always resolves to a string. */
export const previewFor = async (r, uid) => {
  const lm = r.lm
  if (!lm) return ''
  if (lm.type !== 'text' || !lm.enc) return lm.text || ''
  const k = keyOf(r)
  if (cache.has(k)) return cache.get(k) ?? ''
  try {
    const p = await readPayload({ enc: lm.enc, senderId: lm.senderId, ...(r.isGroup ? { groupId: r.id } : { conversationId: r.id }) }, uid)
    const text = typeof p.text === 'string' ? p.text : ''
    cache.set(k, text)
    return text
  } catch {
    cache.set(k, null)
    return stub(lm.text) ? '' : (lm.text || '')
  }
}
export const cachedPreview = (r) => cache.get(keyOf(r))
