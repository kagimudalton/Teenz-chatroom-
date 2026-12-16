// Lets the Windows desktop app sign in with Google through the user's normal browser
// (Google refuses to sign people in inside embedded app windows).
//  1. Desktop app makes a random code and opens   <site>/?desktop_login=CODE   in the browser.
//  2. The signed-in browser page POSTs {code} with its login token here; we park a one-time sign-in token.
//  3. The desktop app polls GET ?code=CODE, receives the token once, and signs in with it.
import { createRequire } from 'module'

let _a
const load = () => {
  if (_a) return _a
  const require = createRequire(import.meta.url)
  const app = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const { getFirestore } = require('firebase-admin/firestore')
  _a = { app, auth: () => getAuth(), db: () => getFirestore() }
  return _a
}
const ensureInit = () => {
  const a = load()
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel.')
  if (!a.app.getApps().length) {
    let key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
    if (key && key.serviceAccount) key = key.serviceAccount
    if (key.private_key && key.private_key.includes('\\n')) key.private_key = key.private_key.replace(/\\n/g, '\n')
    a.app.initializeApp({ credential: a.app.cert(key) })
  }
  return a
}
const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}
const CODE = /^[a-f0-9]{48}$/

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  try {
    const a = ensureInit()
    const db = a.db()
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
      if (!CODE.test(String(b.code || ''))) return res.status(400).json({ error: 'Bad code' })
      const { uid } = await a.auth().verifyIdToken((req.headers.authorization || '').replace('Bearer ', ''))
      const token = await a.auth().createCustomToken(uid)
      await db.doc(`desktopLogins/${b.code}`).set({ token, exp: Date.now() + 5 * 60 * 1000 })
      return res.json({ ok: true })
    }
    if (req.method === 'GET') {
      const code = String(req.query?.code || '')
      if (!CODE.test(code)) return res.status(400).json({ error: 'Bad code' })
      const ref = db.doc(`desktopLogins/${code}`)
      const snap = await ref.get()
      if (!snap.exists) return res.json({ pending: true })
      const { token, exp } = snap.data()
      await ref.delete()
      if (Date.now() > exp) return res.json({ pending: true, expired: true })
      return res.json({ token })
    }
    return res.status(405).json({ error: 'Method not allowed' })
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Something went wrong' })
  }
}
