import { collection, doc, getDoc, setDoc, deleteDoc, updateDoc, onSnapshot, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase.js'

const keyFor = (username) => (username || '').trim().toLowerCase()

/** Publish "username -> uid" so people who know your EXACT username can find you (no directory browsing). */
export const registerUsername = async (uid, username) => {
  const key = keyFor(username)
  if (!key) return
  await setDoc(doc(db, 'usernames', key), { uid, username: username.trim() })
}

export const releaseUsername = async (username) => {
  const key = keyFor(username)
  if (!key) return
  try { await deleteDoc(doc(db, 'usernames', key)) } catch { /* not ours / already gone */ }
}

/** Exact-match lookup. Returns the user profile or null. */
export const lookupUserByUsername = async (username, selfUid) => {
  const key = keyFor(username)
  if (key.length < 3) return null
  const snap = await getDoc(doc(db, 'usernames', key))
  if (!snap.exists()) return null
  const uid = snap.data().uid
  if (!uid || uid === selfUid) return null
  const userSnap = await getDoc(doc(db, 'users', uid))
  return userSnap.exists() ? { ...userSnap.data(), uid } : null
}

export const saveContact = async (ownerUid, contactUid, customName = '') => {
  await setDoc(doc(db, 'users', ownerUid, 'contacts', contactUid), {
    uid: contactUid,
    customName: (customName || '').trim(),
    savedAt: serverTimestamp(),
  })
}

export const renameContact = async (ownerUid, contactUid, customName) => {
  await updateDoc(doc(db, 'users', ownerUid, 'contacts', contactUid), { customName: (customName || '').trim() })
}

export const removeContact = async (ownerUid, contactUid) => {
  await deleteDoc(doc(db, 'users', ownerUid, 'contacts', contactUid))
}

export const subscribeToContacts = (ownerUid, callback) =>
  onSnapshot(collection(db, 'users', ownerUid, 'contacts'), (snap) => {
    const map = {}
    snap.docs.forEach((d) => { map[d.id] = { uid: d.id, ...d.data() } })
    callback(map)
  }, (err) => {
    console.warn('Contacts listener error:', err)
    callback({})
  })

export const getUserProfile = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid))
  return snap.exists() ? { ...snap.data(), uid } : { uid, username: 'Unknown' }
}
