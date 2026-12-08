// Which statuses this phone has already watched (kept on the phone, per account).
const key = (uid) => `teenz_seen_stories_${uid}`
const read = (uid) => { try { return new Set(JSON.parse(localStorage.getItem(key(uid)) || '[]')) } catch { return new Set() } }
export const getSeen = (uid) => read(uid)
export const markSeen = (uid, storyId) => {
  if (!uid || !storyId) return
  try {
    const s = read(uid)
    if (s.has(storyId)) return
    s.add(storyId)
    localStorage.setItem(key(uid), JSON.stringify([...s].slice(-400)))
    window.dispatchEvent(new Event('teenz-story-seen'))
  } catch { /* storage blocked: the ring just stays as it is */ }
}
export const allSeen = (seen, stories) => stories.every((s) => seen.has(s.storyId))
