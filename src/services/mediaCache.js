import { useEffect, useState } from 'react'
import { putBlob, getBlob, delBlob, listBlobs } from './blobStore.js'

// Status photos, videos, voice notes and music are saved on the phone as they arrive,
// so they still play with no internet. Old files are cleaned out automatically.
const MAX_ONE = 60 * 1024 * 1024
const MAX_TOTAL = 250 * 1024 * 1024
const KEEP_MS = 3 * 24 * 3600 * 1000
const seen = new Set()
let running = 0
const queue = []

const pump = () => {
  while (running < 2 && queue.length) {
    const url = queue.shift()
    running++
    ;(async () => {
      try {
        if (await getBlob(`m:${url}`)) return
        const res = await fetch(url, { mode: 'cors' })
        if (!res.ok) return
        const blob = await res.blob()
        if (blob.size && blob.size <= MAX_ONE) await putBlob(`m:${url}`, blob, { kind: 'status' })
      } catch { /* offline or blocked: it will just stream normally */ } finally { running--; pump() }
    })()
  }
}

/** Call with the stories list; saves any media that is not saved yet. */
export const cacheStoryMedia = (groups) => {
  try { if (navigator.connection?.saveData) return } catch { /* ignore */ }
  for (const g of groups || []) for (const s of g.stories || []) {
    for (const u of [s.mediaURL, s.musicURL]) {
      if (u && !seen.has(u)) { seen.add(u); queue.push(u) }
    }
  }
  pump()
}

export const pruneMediaCache = async () => {
  const items = (await listBlobs()).filter((i) => /^(m|d):/.test(String(i.key)))
  const now = Date.now()
  const keep = (i) => now - i.t <= (String(i.key).startsWith('d:') ? 14 * 24 * 3600 * 1000 : KEEP_MS)
  for (const i of items) if (!keep(i)) await delBlob(i.key)
  let left = items.filter(keep).sort((a, b) => a.t - b.t)
  let total = left.reduce((n, i) => n + (i.size || 0), 0)
  while (total > MAX_TOTAL && left.length) { const o = left.shift(); total -= o.size || 0; await delBlob(o.key) }
}

/** Returns a local copy of the file when one is saved, otherwise the normal web address. */
export const useCachedUrl = (url) => {
  const [src, setSrc] = useState(url)
  useEffect(() => {
    setSrc(url)
    if (!url) return
    let dead = false
    let obj = null
    getBlob(`m:${url}`).then((r) => { if (r?.blob && !dead) { obj = URL.createObjectURL(r.blob); setSrc(obj) } })
    return () => { dead = true; if (obj) URL.revokeObjectURL(obj) }
  }, [url])
  return src
}

// Photos and videos people send you in chats are kept on the phone too, so they still open with no internet.
const CHAT_MAX = 40 * 1024 * 1024
const chatSaving = new Set()
export const saveChatMedia = async (url) => {
  if (!url || chatSaving.has(url)) return
  chatSaving.add(url)
  try {
    if (navigator.onLine === false || navigator.connection?.saveData) return
    if (await getBlob(`d:${url}`)) return
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return
    const blob = await res.blob()
    if (blob.size && blob.size <= CHAT_MAX) await putBlob(`d:${url}`, blob, { kind: 'chat' })
  } catch { /* streams normally */ } finally { chatSaving.delete(url) }
}

/** Shows the saved copy when there is one (works offline); otherwise the web address, and saves it for next time. */
export const useChatMedia = (url) => {
  const [src, setSrc] = useState(url)
  useEffect(() => {
    setSrc(url)
    if (!url) return
    let dead = false
    let obj = null
    getBlob(`d:${url}`).then((r) => {
      if (dead) return
      if (r?.blob) { obj = URL.createObjectURL(r.blob); setSrc(obj) } else saveChatMedia(url)
    })
    return () => { dead = true; if (obj) URL.revokeObjectURL(obj) }
  }, [url])
  return src
}
