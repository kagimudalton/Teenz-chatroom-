// Vercel serverless function: creates the default public rooms (safe to call many times).
import { createRequire } from 'module'

// firebase-admin is loaded only when a request arrives, so a load problem returns a readable error instead of crashing the function
let _admin
const load = () => {
  if (_admin) return _admin
  const require = createRequire(import.meta.url)
  const { initializeApp, getApps, cert } = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const { getFirestore, FieldValue } = require('firebase-admin/firestore')
  const { getMessaging } = require('firebase-admin/messaging')
  _admin = {
    apps: { get length() { return getApps().length } },
    initializeApp,
    credential: { cert },
    auth: () => getAuth(),
    messaging: () => getMessaging(),
    firestore: Object.assign(() => getFirestore(), { FieldValue }),
  }
  return _admin
}
const admin = new Proxy({}, { get: (_, k) => load()[k] })

let db
const ensureInit = () => {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel (Settings > Environment Variables). Add it, then redeploy.')
  if (!admin.apps.length) {
    let key
    try { key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT) } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole downloaded key file, including the curly braces.') }
    if (key && typeof key === 'object' && key.serviceAccount) key = key.serviceAccount
    for (const f of ['project_id', 'client_email', 'private_key']) if (!key?.[f] || typeof key[f] !== 'string') throw new Error(`FIREBASE_SERVICE_ACCOUNT is missing "${f}". Paste the full service-account key file (Firebase > Project settings > Service accounts > Generate new private key).`)
    if (key.private_key.includes('\\n')) key.private_key = key.private_key.replace(/\\n/g, '\n')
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
    return res.status(500).json({ error: e.message || 'Server error', where: String(e.stack || '').split('\n')[1] || '' })
  }
}
