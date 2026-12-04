// Vercel serverless function: permanently deletes the signed-in user's account and removes them from everyone else's app.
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

// Started lazily inside the handler so a missing/bad key gives a readable error instead of a crash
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
const FV = new Proxy({}, { get: (_, k) => { const F = admin.firestore.FieldValue; const v = F[k]; return typeof v === 'function' ? v.bind(F) : v } })

const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

const step = async (name, fn, log) => { try { await fn() } catch (e) { log.push(`${name}: ${e.message}`) } }

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method === 'GET') return res.json({ ok: true, hasServiceAccount: !!process.env.FIREBASE_SERVICE_ACCOUNT })
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  try {
    ensureInit()
    const idToken = (req.headers.authorization || '').replace('Bearer ', '')
    const decoded = await admin.auth().verifyIdToken(idToken)
    const uid = decoded.uid
    // must have signed in again within the last 5 minutes
    if (Date.now() / 1000 - decoded.auth_time > 300) return res.status(401).json({ error: 'Please confirm your password again and retry.' })

    const userRef = db.doc(`users/${uid}`)
    const user = (await userRef.get()).data() || {}
    const log = []

    // 1. Every chat with this person disappears for the other side too (messages included)
    await step('conversations', async () => {
      const snap = await db.collection('conversations').where('participants', 'array-contains', uid).get()
      for (const d of snap.docs) await db.recursiveDelete(d.ref)
    }, log)

    // 2. Groups: leave every group; groups with nobody left are deleted
    await step('groups', async () => {
      const snap = await db.collection('groups').where('members', 'array-contains', uid).get()
      for (const d of snap.docs) {
        const members = (d.data().members || []).filter((m) => m !== uid)
        if (!members.length) { await db.recursiveDelete(d.ref); continue }
        const admins = (d.data().admins || []).filter((m) => m !== uid)
        await d.ref.update({ members: FV.arrayRemove(uid), admins: admins.length ? FV.arrayRemove(uid) : [members[0]] })
      }
    }, log)

    // 3. Statuses/stories
    await step('stories', async () => {
      const snap = await db.collection('stories').where('ownerId', '==', uid).get()
      for (const d of snap.docs) await db.recursiveDelete(d.ref)
    }, log)

    // 4. Calls
    await step('calls', async () => {
      for (const field of ['callerId', 'receiverId']) {
        const snap = await db.collection('calls').where(field, '==', uid).get()
        for (const d of snap.docs) await db.recursiveDelete(d.ref)
      }
    }, log)

    // 5. Other people's saved-contact entries for me (needs a one-time index; harmless if missing)
    await step('contacts', async () => {
      const snap = await db.collectionGroup('contacts').where('uid', '==', uid).get()
      await Promise.all(snap.docs.map((d) => d.ref.delete()))
    }, log)

    // 6. Findable names / codes
    await step('username', async () => { if (user.username) await db.doc(`usernames/${String(user.username).trim().toLowerCase()}`).delete() }, log)
    await step('email index', async () => {
      if (decoded.email) {
        const { createHash } = await import('node:crypto')
        await db.doc(`emailIndex/${createHash('sha256').update('e:' + decoded.email.trim().toLowerCase()).digest('hex')}`).delete()
      }
    }, log)
    await step('phone index', async () => { if (user.phoneHash) await db.doc(`phoneIndex/${user.phoneHash}`).delete() }, log)

    // 7. The profile itself (+ saved contacts, scheduled messages) and the login
    await step('profile', async () => { await db.recursiveDelete(userRef) }, log)
    await admin.auth().deleteUser(uid)

    return res.json({ deleted: true, notes: log })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e.message, where: String(e.stack || '').split('\n')[1] || '' })
  }
}
