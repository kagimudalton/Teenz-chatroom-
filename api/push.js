// Vercel serverless function: sends a push notification to a user's phone(s) via Firebase Cloud Messaging.
// Needs the env var FIREBASE_SERVICE_ACCOUNT (the whole service-account JSON) in Vercel.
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

const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

const preview = (kind, text) => {
  if (kind === 'text') return (text || '').slice(0, 120) || 'New message'
  const m = { image: '📷 Photo', video: '🎬 Video', audio: '🎤 Voice message', sticker: '😊 Sticker', capsule: '🎁 Time capsule' }
  return m[kind] || '📎 Attachment'
}

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method === 'GET') {
    const out = { ok: true, hasServiceAccount: !!process.env.FIREBASE_SERVICE_ACCOUNT }
    try { ensureInit(); out.init = 'ok'; await db.collection('rateLimits').limit(1).get(); out.firestore = 'ok'; await admin.auth().listUsers(1); out.auth = 'ok' }
    catch (e) { out.ok = false; out.problem = e.message; out.where = String(e.stack || '').split('\n')[1] || '' }
    return res.json(out)
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  try {
    ensureInit()
    const idToken = (req.headers.authorization || '').replace('Bearer ', '')
    const { uid: senderUid } = await admin.auth().verifyIdToken(idToken)
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})

    const senderSnap = await db.doc(`users/${senderUid}`).get()
    const sender = senderSnap.data() || {}
    let targets = []
    let title = sender.username || 'Amiko'
    let body = ''
    let channel = 'messages'
    const data = { type: b.type || 'message' }
    let ttl = 4 * 7 * 24 * 3600 * 1000
    let encForNative = null

    if (b.type === 'test') {
      const tokens = ((await db.doc(`users/${senderUid}`).get()).data() || {}).fcmTokens || []
      if (!tokens.length) return res.json({ sent: 0, problem: 'This account has no phone registered yet (no fcmTokens). Tap "Turn on notifications" in the phone app first.' })
      const r = await admin.messaging().sendEachForMulticast({
        tokens, notification: { title: 'Amiko', body: 'Test notification ✅ it works' }, data: { type: 'test' },
        android: { priority: 'high', notification: { channelId: 'messages', sound: 'default' } },
      })
      // old phones (reinstalled app, replaced phone) are dead addresses: remove them so they stop causing errors
      const dead = tokens.filter((_, i) => !r.responses[i].success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.responses[i].error?.code || ''))
      if (dead.length) await db.doc(`users/${senderUid}`).update({ fcmTokens: admin.firestore.FieldValue.arrayRemove(...dead) })
      const other = r.responses.filter((x, i) => !x.success && !dead.includes(tokens[i])).map((x) => x.error?.code + ': ' + x.error?.message)
      return res.json({ sent: r.successCount, phones: tokens.length, removedOld: dead.length, errors: other })
    }
    if (b.type === 'callCancel') {
      // the caller hung up before an answer: stop the ringing on the receiver's phone
      const call = (await db.doc(`calls/${b.callId}`).get()).data()
      if (!call || call.callerId !== senderUid || call.receiverId !== b.toUid) return res.status(403).json({ error: 'not your call' })
      const ru = (await db.doc(`users/${b.toUid}`).get()).data() || {}
      const tk = ru.nativeRing === true ? (ru.fcmTokens || []) : []
      if (!tk.length) return res.json({ sent: 0 })
      const r = await admin.messaging().sendEachForMulticast({ tokens: tk, data: { type: 'callCancel', callCancel: '1', callId: String(b.callId) }, android: { priority: 'high', ttl: 30000 } })
      return res.json({ sent: r.successCount })
    }
    if (b.type === 'story') {
      // a status was posted: tell the people who saved this person (they are the ones who can see it)
      const st = (await db.doc(`stories/${b.storyId}`).get()).data()
      if (!st || st.ownerId !== senderUid) return res.status(403).json({ error: 'not your status' })
      try {
        const saved = await db.collectionGroup('contacts').where('uid', '==', senderUid).limit(300).get()
        targets = saved.docs.map((d) => d.ref.parent.parent?.id).filter((x) => x && x !== senderUid)
          .filter((x) => !(st.hideFrom || []).includes(x) && (!Array.isArray(st.visibleTo) || st.visibleTo.includes(x)))
      } catch (e) {
        // the first time, Firebase may ask for a one-click index: the message carries the link
        return res.json({ sent: 0, problem: 'Create the contacts index: ' + e.message })
      }
      body = st.type === 'text' ? '📝 posted a status' : st.type === 'video' ? '🎬 posted a status' : st.type === 'audio' ? '🎤 posted a status' : '📸 posted a status'
      channel = 'messages'
      ttl = 6 * 3600 * 1000
      Object.assign(data, { storyId: b.storyId, fromUid: senderUid })
    } else if (b.type === 'call') {
      const call = (await db.doc(`calls/${b.callId}`).get()).data()
      if (!call || call.callerId !== senderUid || call.receiverId !== b.toUid) return res.status(403).json({ error: 'not your call' })
      targets = [b.toUid]
      body = `Incoming ${call.type === 'video' ? 'video' : 'voice'} call`
      channel = 'calls'
      ttl = 30000
      Object.assign(data, { callId: b.callId, callType: call.type, fromUid: senderUid })
    } else if (b.type === 'group') {
      const g = (await db.doc(`groups/${b.groupId}`).get()).data()
      if (!g || !(g.members || []).includes(senderUid)) return res.status(403).json({ error: 'not a member' })
      targets = (g.members || []).filter((m) => m !== senderUid && !(g.mutedFor || []).includes(m))
      title = g.name || 'Group'
      body = `${sender.username || 'Someone'}: ${preview(b.kind, b.text)}`
      Object.assign(data, { groupId: b.groupId })
    } else {
      const c = (await db.doc(`conversations/${b.conversationId}`).get()).data()
      // the locked text (never plain) goes along so the receiver's phone can unlock it itself; skipped if too big for a push
      if (b.enc && b.kind === 'text' && typeof b.enc === 'object') { const j = JSON.stringify(b.enc); if (j.length <= 2800) encForNative = j }
      const p = c?.participants || []
      if (!p.includes(senderUid) || !p.includes(b.toUid)) return res.status(403).json({ error: 'not in this chat' })
      if ((c.mutedFor || []).includes(b.toUid)) return res.json({ sent: 0, reason: 'muted' })
      targets = [b.toUid]
      body = preview(b.kind, b.text)
      Object.assign(data, { conversationId: b.conversationId, fromUid: senderUid })
      if (/^https:\/\//.test(sender.photoURL || '')) data.photo = sender.photoURL
    }

    let sent = 0
    for (const uid of targets) {
      const u = (await db.doc(`users/${uid}`).get()).data() || {}
      const tokens = u.fcmTokens || []
      if (!tokens.length) continue
      // show the name the receiver saved this person as (WhatsApp-style)
      let shownTitle = title
      if (b.type !== 'group') {
        const cs = await db.doc(`users/${uid}/contacts/${senderUid}`).get()
        if (cs.exists && cs.data().customName) shownTitle = cs.data().customName
      }
      const u2 = u
      // locked text + a phone that can unlock it by itself: send data only, the phone shows the real text. Otherwise a normal notification.
      const nativeText = !!encForNative && b.type !== 'group' && u2.nativeNotify === true
      // a phone with the new app rings by itself (full screen, even when the app is closed): data only
      const nativeRing = b.type === 'call' && u2.nativeRing === true
      const r = await admin.messaging().sendEachForMulticast(nativeRing ? {
        tokens,
        data: { ...data, callRing: '1', title: shownTitle, body },
        android: { priority: 'high', ttl },
      } : nativeText ? {
        tokens,
        data: { ...data, nativeText: '1', enc: encForNative, senderId: senderUid, title: shownTitle, body },
        android: { priority: 'high', ttl },
      } : {
        tokens,
        notification: { title: shownTitle, body },
        data,
        android: { priority: 'high', ttl, notification: { channelId: channel, sound: 'default', tag: data.conversationId || data.groupId || data.callId } },
      })
      sent += r.successCount
      const dead = tokens.filter((_, i) => !r.responses[i].success && /registration-token-not-registered|invalid-argument/.test(r.responses[i].error?.code || ''))
      if (dead.length) await db.doc(`users/${uid}`).update({ fcmTokens: admin.firestore.FieldValue.arrayRemove(...dead) })
    }
    return res.json({ sent })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e.message, where: String(e.stack || '').split('\n')[1] || '' })
  }
}
