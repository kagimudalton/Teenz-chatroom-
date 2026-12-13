// Vercel serverless function: the developer sends ONE message that lands in every user's chat.
// Only accounts listed in the ADMIN_UIDS env var (comma separated Firebase user ids) are allowed.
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

// Announcements come from an official sender, never from the admin's own account
const SYSTEM_UID = 'teenz_team'
const SYSTEM_NAME = 'Amiko Team'
const require_ts = () => createRequire(import.meta.url)('firebase-admin/firestore').Timestamp

const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method === 'GET') return res.json({ ok: true, hasServiceAccount: !!process.env.FIREBASE_SERVICE_ACCOUNT })
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  try {
    ensureInit()
    const idToken = (req.headers.authorization || '').replace('Bearer ', '')
    const { uid: adminUid } = await admin.auth().verifyIdToken(idToken)
    const allowed = (process.env.ADMIN_UIDS || '').split(',').map((s) => s.trim()).filter(Boolean)
    if (!allowed.includes(adminUid)) return res.json({ admin: false })

    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})

    // The developer sets the picture of a public room (members cannot edit public rooms)
    if (b.roomPhoto) {
      const id = String(b.roomPhoto.roomId || '')
      const url = String(b.roomPhoto.photoURL || '')
      if (!id || !/^https:\/\//.test(url)) return res.status(400).json({ error: 'Missing room or picture' })
      const ref = db.doc(`groups/${id}`)
      const g = await ref.get()
      if (!g.exists || g.data().creatorId !== 'teenz') return res.status(400).json({ error: 'Only the built-in public rooms can be changed here' })
      await ref.update({ photoURL: url })
      return res.json({ admin: true, ok: true })
    }

    const usersSnap = await db.collection('users').select('fcmTokens', 'username').get()
    const targets = usersSnap.docs.filter((d) => d.id !== adminUid && d.id !== SYSTEM_UID)
    if (b.check) return res.json({ admin: true, users: targets.length })

    const text = String(b.text || '').trim().slice(0, 1000)
    const mediaURL = /^https:\/\//.test(String(b.mediaURL || '')) ? String(b.mediaURL) : null
    const mediaType = mediaURL ? (b.mediaType === 'video' ? 'video' : b.mediaType === 'audio' ? 'audio' : 'image') : null
    let mode = ['message', 'status', 'both'].includes(b.mode) ? b.mode : 'message'
    if (mediaType === 'audio') mode = 'message' // voice notes go to chats only
    if (!text && !mediaURL) return res.status(400).json({ error: 'Write something or attach a photo or video' })
    const adminName = SYSTEM_NAME
    await db.doc(`users/${SYSTEM_UID}`).set({ uid: SYSTEM_UID, username: SYSTEM_NAME, displayName: SYSTEM_NAME, bio: 'Official messages from the Amiko team', official: true, createdAt: FV.serverTimestamp() }, { merge: true })
    const preview = text || (mediaType === 'video' ? '🎬 Video' : mediaType === 'audio' ? '🎤 Voice message' : '📷 Photo')

    let delivered = 0
    if (mode === 'status' || mode === 'both') {
      const Timestamp = require_ts()
      const story = { ownerId: SYSTEM_UID, mediaURL, type: mediaURL ? mediaType : 'text', caption: mediaURL ? text : '', musicURL: null, createdAt: FV.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 24 * 3600 * 1000), viewerCount: 0 }
      if (!mediaURL) { story.text = text; story.background = String(b.background || 'purple-cyan') }
      await db.collection('stories').add(story)
    }
    if (mode !== 'status') for (let i = 0; i < targets.length; i += 200) {
      const chunk = targets.slice(i, i + 200)
      const convRefs = chunk.map((d) => db.doc(`conversations/${[SYSTEM_UID, d.id].sort().join('_')}`))
      const convSnaps = await db.getAll(...convRefs)
      const batch = db.batch()
      chunk.forEach((d, k) => {
        const convRef = convRefs[k]
        const conversationId = convRef.id
        const msgRef = convRef.collection('messages').doc()
        batch.set(msgRef, {
          messageId: msgRef.id, conversationId, senderId: SYSTEM_UID, receiverId: d.id, type: mediaType || 'text', text, mediaURL,
          stickerId: null, callType: null, callStatus: null, replyTo: null, viewOnce: false, viewOnceOpened: false,
          status: 'sent', createdAt: FV.serverTimestamp(), expiresAt: null, deletedFor: [], announcement: true,
        })
        const base = {
          lastMessage: { text: preview, type: mediaType || 'text', senderId: SYSTEM_UID }, lastMessageAt: FV.serverTimestamp(),
          unreadCount: { [d.id]: FV.increment(1) },
        }
        if (convSnaps[k].exists) batch.set(convRef, base, { merge: true })
        else batch.set(convRef, { ...base, conversationId, participants: [SYSTEM_UID, d.id], createdAt: FV.serverTimestamp(), unreadCount: { [SYSTEM_UID]: 0, [d.id]: 1 } })
        delivered++
      })
      await batch.commit()
    }

    const tokens = mode === 'status' ? [] : targets.flatMap((d) => d.data().fcmTokens || [])
    let pushed = 0
    for (let i = 0; i < tokens.length; i += 500) {
      const r = await admin.messaging().sendEachForMulticast({
        tokens: tokens.slice(i, i + 500),
        notification: { title: `📣 ${adminName}`, body: preview.slice(0, 140) },
        data: { type: 'announcement' },
        android: { priority: 'high', notification: { channelId: 'messages', sound: 'default' } },
      })
      pushed += r.successCount
    }
    return res.json({ admin: true, delivered, pushed, status: mode !== 'message' })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e.message, where: String(e.stack || '').split('\n')[1] || '' })
  }
}
