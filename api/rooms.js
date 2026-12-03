// Vercel serverless function: creates the default public rooms (safe to call many times).
import admin from 'firebase-admin'

let db
const ensureInit = () => {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel (Settings > Environment Variables). Add it, then redeploy.')
  if (!admin.apps.length) {
    let key
    try { key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT) } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.') }
    admin.initializeApp({ credential: admin.credential.cert(key) })
  }
  db = admin.firestore()
}

const ROOMS = [
  ['lounge', 'Teenz Lounge', '🏠', 'The main hangout. Say hi!'],
  ['music', 'Music', '🎵', 'Songs, artists, playlists'],
  ['gaming', 'Gaming', '🎮', 'Games, squads, clips'],
  ['school', 'School & Study', '📚', 'Homework help, exams, school life'],
  ['sports', 'Sports', '⚽', 'Football, basketball and more'],
  ['memes', 'Memes & Fun', '😂', 'Memes, jokes, random stuff'],
]

const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.json({ ok: true, hasServiceAccount: !!process.env.FIREBASE_SERVICE_ACCOUNT })
  try {
    ensureInit()
    await admin.auth().verifyIdToken((req.headers.authorization || '').replace('Bearer ', ''))
    let created = 0
    for (const [id, name, emoji, description] of ROOMS) {
      const ref = db.doc(`groups/${id}`)
      if ((await ref.get()).exists) continue
      await ref.set({
        name: `${emoji} ${name}`, description, photoURL: '', creatorId: 'teenz', admins: [], members: [],
        isPublic: true, isRoom: true, createdAt: admin.firestore.FieldValue.serverTimestamp(),
        lastMessage: null, lastMessageAt: admin.firestore.FieldValue.serverTimestamp(), unreadCount: {},
      })
      created++
    }
    return res.json({ ok: true, created })
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Server error' })
  }
}
