// "Sign out" should leave nothing readable on the phone. The offline copy of chats and people lives in the browser's
// database, which can only be removed before the app opens it, so sign-out leaves a note and the next start does the cleaning.
// The chat key (needed to read your private messages again) is NOT removed here: it is protected, and you can also restore it from your backup.
const FLAG = 'teenz_wipe_cache'
export const requestWipe = () => { try { localStorage.setItem(FLAG, '1') } catch { /* ignore */ } }

export const wipeIfRequested = async () => {
  let want = false
  try { want = localStorage.getItem(FLAG) === '1' } catch { /* ignore */ }
  if (!want) return
  try {
    const names = []
    if (indexedDB.databases) { for (const d of await indexedDB.databases()) if (d.name && d.name.startsWith('firestore/')) names.push(d.name) }
    else names.push(`firestore/[DEFAULT]/${import.meta.env.VITE_FIREBASE_PROJECT_ID}/main`)
    await Promise.all(names.map((n) => new Promise((res) => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => res() })))
    for (const k of Object.keys(localStorage)) if (/^(teenz_seen_stories_|teenz_reminders_|teenz_wallpaper|teenz_chat_)/.test(k)) localStorage.removeItem(k)
    if ('caches' in window) { for (const k of await caches.keys()) if (/media|avatar|img/i.test(k)) await caches.delete(k) }
    localStorage.removeItem(FLAG)
  } catch (e) { console.warn('Could not clear the saved copy', e) }
}
