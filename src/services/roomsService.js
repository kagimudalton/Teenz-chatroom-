import { collection, query, where, getDocs, getDoc, setDoc, doc, updateDoc, arrayUnion, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase.js'

const ROOMS = [
  ['lounge', 'Teenz Lounge', '🏠', 'The main hangout. Say hi!'],
  ['music', 'Music', '🎵', 'Songs, artists, playlists'],
  ['gaming', 'Gaming', '🎮', 'Games, squads, clips'],
  ['school', 'School & Study', '📚', 'Homework help, exams, school life'],
  ['sports', 'Sports', '⚽', 'Football, basketball and more'],
  ['memes', 'Memes & Fun', '😂', 'Memes, jokes, random stuff'],
]

/** Creates the default rooms if missing. Done from the app itself (no server key needed). */
export const seedRooms = async () => {
  for (const [id, name, emoji, description] of ROOMS) {
    const ref = doc(db, 'groups', id)
    if ((await getDoc(ref)).exists()) continue
    await setDoc(ref, {
      name: `${emoji} ${name}`, description, photoURL: '', creatorId: 'teenz', admins: [], members: [],
      isPublic: true, isRoom: true, createdAt: serverTimestamp(), lastMessage: null, lastMessageAt: serverTimestamp(), unreadCount: {},
    })
  }
}

export const listRooms = async () => {
  const snap = await getDocs(query(collection(db, 'groups'), where('isPublic', '==', true)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export const joinRoom = async (roomId, uid) => {
  await updateDoc(doc(db, 'groups', roomId), { members: arrayUnion(uid), [`unreadCount.${uid}`]: 0 })
}

/** New users land in Teenz Lounge automatically (once per account, per device). */
export const autoJoinLounge = async (uid) => {
  const key = `teenz_lounge_${uid}`
  try { if (localStorage.getItem(key)) return } catch { /* ignore */ }
  try {
    await seedRooms()
    await joinRoom('lounge', uid)
    try { localStorage.setItem(key, '1') } catch { /* ignore */ }
  } catch { /* try again next time */ }
}
