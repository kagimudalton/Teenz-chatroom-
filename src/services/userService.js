import { doc, updateDoc, onSnapshot, serverTimestamp, collection, getDoc, getDocs, query, where, arrayUnion, arrayRemove } from 'firebase/firestore'
import { db } from './firebase.js'

// Update online status
export const setOnlineStatus = async (userId, isOnline) => {
  try {
    await updateDoc(doc(db, 'users', userId), {
      isOnline,
      lastSeen: serverTimestamp(),
    })
  } catch (err) {
    console.warn('setOnlineStatus failed:', err)
  }
}

// "Online" only counts if the phone checked in recently (so a killed app doesn't stay online forever)
const ONLINE_FRESH_MS = 150 * 1000
const isFreshOnline = (data) => {
  if (!data?.isOnline) return false
  const t = data.lastSeen?.toMillis?.() ?? (data.lastSeen ? new Date(data.lastSeen).getTime() : 0)
  return !!t && Date.now() - t < ONLINE_FRESH_MS
}

// Subscribe to a user's online status (re-checks freshness every 30s)
export const subscribeToUserStatus = (userId, callback) => {
  let latest = null
  const emit = () => {
    if (!latest) return
    const isPrivate = latest.showLastSeen === false
    callback({
      isOnline: isPrivate ? false : isFreshOnline(latest),
      lastSeen: isPrivate ? null : latest.lastSeen,
      isPrivate,
      battery: latest.battery || null,
    })
  }
  const unsub = onSnapshot(doc(db, 'users', userId), (snap) => {
    if (snap.exists()) { latest = snap.data(); emit() }
  })
  const timer = setInterval(emit, 30000)
  return () => { unsub(); clearInterval(timer) }
}

// Format last seen time
export const formatLastSeen = (lastSeen) => {
  if (!lastSeen) return 'last seen a while ago'
  const date = lastSeen?.toDate ? lastSeen.toDate() : new Date(lastSeen)
  const now = new Date()
  const diffMs = now - date
  const diffMins = Math.floor(diffMs / 1000 / 60)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `last seen ${diffMins}m ago`
  if (diffHours < 24) return `last seen ${diffHours}h ago`
  if (diffDays === 1) return 'last seen yesterday'
  return `last seen ${date.toLocaleDateString()}`
}

// Block a user
export const blockUser = async (currentUserId, blockedUserId) => {
  await updateDoc(doc(db, 'users', currentUserId), {
    blockedUsers: arrayUnion(blockedUserId),
  })
}

export const unblockUser = async (currentUserId, blockedUserId) => {
  await updateDoc(doc(db, 'users', currentUserId), {
    blockedUsers: arrayRemove(blockedUserId),
  })
}

export const getBlockedUsers = async (currentUserId) => {
  const snap = await getDoc(doc(db, 'users', currentUserId))
  const blockedIds = snap.exists() ? (snap.data().blockedUsers || []) : []
  if (blockedIds.length === 0) return []
  const profiles = await Promise.all(blockedIds.map(async (uid) => {
    const userSnap = await getDoc(doc(db, 'users', uid))
    return userSnap.exists() ? { ...userSnap.data(), uid } : null
  }))
  return profiles.filter(Boolean)
}

// Report a user
export const reportUser = async (reporterId, reportedId, reason, messageContext = null) => {
  const { addDoc } = await import('firebase/firestore')
  await addDoc(collection(db, 'reports'), {
    reporterId,
    reportedId,
    reason,
    messageId: messageContext?.messageId || null,
    messageSnapshot: messageContext?.text || null,
    createdAt: serverTimestamp(),
    status: 'pending',
  })
}
