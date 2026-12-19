// A tiny file cabinet on the phone (IndexedDB) for media that should work offline.
const DB = 'amiko-blobs'
const STORE = 'blobs'
let dbp
const open = () => {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return dbp
}
const run = async (mode, fn) => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const out = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(out?.result)
    tx.onerror = () => reject(tx.error)
  })
}
export const putBlob = (key, blob, meta = {}) => run('readwrite', (s) => s.put({ blob, t: Date.now(), size: blob.size, ...meta }, key)).catch(() => {})
export const getBlob = (key) => run('readonly', (s) => s.get(key)).catch(() => null)
export const delBlob = (key) => run('readwrite', (s) => s.delete(key)).catch(() => {})
export const listBlobs = async () => {
  try {
    const db = await open()
    return await new Promise((resolve) => {
      const out = []
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor()
      req.onsuccess = () => { const c = req.result; if (c) { out.push({ key: c.key, t: c.value.t, size: c.value.size, kind: c.value.kind }); c.continue() } else resolve(out) }
      req.onerror = () => resolve(out)
    })
  } catch { return [] }
}
