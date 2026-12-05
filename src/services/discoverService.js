import { collection, query, orderBy, limit, getDocs, getDoc, setDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase.js'

export const INTERESTS = ['🎵 Music', '🎮 Gaming', '⚽ Sports', '📚 School', '🎬 Movies', '🎨 Art', '💃 Dance', '📸 Photos', '🍳 Food', '🐶 Animals', '💻 Tech', '😂 Memes', '✈️ Travel', '👗 Fashion', '📖 Reading', '🏋️ Fitness']

/** My own Discover card, or null when I'm hidden. */
export const getMyDiscover = async (uid) => {
  const s = await getDoc(doc(db, 'discover', uid))
  return s.exists() ? s.data() : null
}

/** Opt in (or update): only username, photo, short bio and interests are shown. Never email or phone. */
export const showMeInDiscover = async (uid, profile, interests) => {
  await setDoc(doc(db, 'discover', uid), {
    uid,
    username: profile?.username || 'user',
    photoURL: profile?.photoURL || '',
    bio: (profile?.bio || '').slice(0, 80),
    interests: interests.slice(0, 5),
    updatedAt: serverTimestamp(),
  })
}

export const hideFromDiscover = (uid) => deleteDoc(doc(db, 'discover', uid))

export const listDiscover = async () => {
  const snap = await getDocs(query(collection(db, 'discover'), orderBy('updatedAt', 'desc'), limit(40)))
  return snap.docs.map((d) => d.data())
}
