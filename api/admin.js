// Vercel serverless function for the developer's "Amiko Hub": reports, ban / mute, find a user, usage stats.
// Only accounts listed in ADMIN_UIDS may call it.
import { createRequire } from 'module'

let _a
const load = () => {
  if (_a) return _a
  const require = createRequire(import.meta.url)
  const app = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const fs = require('firebase-admin/firestore')
  _a = { app, auth: () => getAuth(), db: () => fs.getFirestore(), FieldValue: fs.FieldValue, Timestamp: fs.Timestamp }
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
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
}

const findUser = async (db, q) => {
  q = String(q || '').trim().replace(/^@/, '')
  if (!q) throw new Error('Give a username')
  const doc = await db.doc(`users/${q}`).get()
  if (doc.exists) return { uid: doc.id, ...doc.data() }
  for (const field of ['username', 'displayName', 'email']) {
    const s = await db.collection('users').where(field, '==', q).limit(1).get()
    if (!s.empty) return { uid: s.docs[0].id, ...s.docs[0].data() }
  }
  throw new Error(`No user found for "${q}". Use the exact username or email.`)
}
const brief = (u) => ({ uid: u.uid, username: u.username || u.displayName || '(no name)', photoURL: u.photoURL || '', createdAt: u.createdAt?.toMillis?.() || null, lastSeen: u.lastSeen?.toMillis?.() || null })

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  try {
    const a = ensureInit()
    const { uid: me } = await a.auth().verifyIdToken((req.headers.authorization || '').replace('Bearer ', ''))
    const allowed = (process.env.ADMIN_UIDS || '').split(',').map((s) => s.trim()).filter(Boolean)
    if (!allowed.includes(me)) return res.status(403).json({ error: 'Developer only' })
    const db = a.db()
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
    const act = String(b.action || '')

    if (act === 'reports') {
      const snap = await db.collection('reports').where('status', '==', 'pending').limit(50).get()
      const names = {}
      const nameOf = async (id) => { if (!id) return '?'; if (!names[id]) { const d = await db.doc(`users/${id}`).get(); names[id] = d.exists ? (d.data().username || d.data().displayName || id) : id } return names[id] }
      const items = []
      const docs = snap.docs.sort((x, y) => (y.data().createdAt?.toMillis?.() || 0) - (x.data().createdAt?.toMillis?.() || 0)).slice(0, 15)
      for (const d of docs) {
        const r = d.data()
        items.push({ id: d.id, reportedId: r.reportedId, reported: await nameOf(r.reportedId), reporter: await nameOf(r.reporterId), reason: r.reason || '', snippet: String(r.messageSnapshot || '').slice(0, 160), at: r.createdAt?.toMillis?.() || null })
      }
      return res.json({ items })
    }
    if (act === 'resolveReport') { await db.doc(`reports/${String(b.id)}`).update({ status: b.status === 'actioned' ? 'actioned' : 'dismissed', handledBy: me }); return res.json({ ok: true }) }

    if (act === 'find') { const u = await findUser(db, b.q); const m = (await db.doc(`moderation/${u.uid}`).get()).data() || {}; return res.json({ user: brief(u), banned: !!m.banned, mutedUntil: m.until || 0 }) }

    if (act === 'ban' || act === 'unban') {
      const u = b.uid ? { uid: String(b.uid), ...((await db.doc(`users/${b.uid}`).get()).data() || {}) } : await findUser(db, b.q)
      if (allowed.includes(u.uid)) throw new Error("You can't do that to a developer account")
      const on = act === 'ban'
      await a.auth().updateUser(u.uid, { disabled: on })
      if (on) await a.auth().revokeRefreshTokens(u.uid)
      await db.doc(`moderation/${u.uid}`).set({ banned: on, reason: on ? String(b.reason || '').slice(0, 200) : '', by: me, at: a.FieldValue.serverTimestamp() }, { merge: true })
      return res.json({ ok: true, user: brief(u) })
    }
    if (act === 'mute' || act === 'unmute') {
      const u = b.uid ? { uid: String(b.uid), ...((await db.doc(`users/${b.uid}`).get()).data() || {}) } : await findUser(db, b.q)
      if (allowed.includes(u.uid)) throw new Error("You can't do that to a developer account")
      const hours = Math.min(24 * 30, Math.max(1, Number(b.hours) || 24))
      const until = act === 'mute' ? Date.now() + hours * 3600 * 1000 : 0
      await db.doc(`moderation/${u.uid}`).set({ until, by: me, at: a.FieldValue.serverTimestamp() }, { merge: true })
      return res.json({ ok: true, user: brief(u), until, hours })
    }

    if (act === 'stats') {
      const out = {}
      const day = Date.now() - 24 * 3600 * 1000, week = Date.now() - 7 * 24 * 3600 * 1000
      const T = (ms) => a.Timestamp.fromMillis(ms)
      const count = async (q) => (await q.count().get()).data().count
      const tryCount = async (key, fn) => { try { out[key] = await fn() } catch (e) { out[key] = null; out[`${key}Err`] = String(e.message || e).slice(0, 140) } }
      await tryCount('users', () => count(db.collection('users')))
      await tryCount('newToday', () => count(db.collection('users').where('createdAt', '>=', T(day))))
      await tryCount('newWeek', () => count(db.collection('users').where('createdAt', '>=', T(week))))
      // "online" = flagged online AND checked in within the last 2.5 minutes (apps that were closed abruptly stay flagged forever)
      await tryCount('online', async () => {
        const snap = await db.collection('users').where('isOnline', '==', true).select('lastSeen').limit(3000).get()
        const fresh = Date.now() - 150 * 1000
        return snap.docs.filter((d) => (d.data().lastSeen?.toMillis?.() || 0) >= fresh).length
      })
      await tryCount('statuses24h', () => count(db.collection('stories').where('createdAt', '>=', T(day))))
      await tryCount('banned', () => count(db.collection('moderation').where('banned', '==', true)))
      await tryCount('pendingReports', () => count(db.collection('reports').where('status', '==', 'pending')))
      await tryCount('messages24h', async () => {
        // add up the busy chats and groups of the last day (needs no special database index)
        let total = 0
        for (const col of ['conversations', 'groups']) {
          const live = await db.collection(col).where('lastMessageAt', '>=', T(day)).limit(400).get()
          for (let i = 0; i < live.docs.length; i += 20) {
            const part = await Promise.all(live.docs.slice(i, i + 20).map((d) => count(d.ref.collection('messages').where('createdAt', '>=', T(day)))))
            total += part.reduce((x, y) => x + y, 0)
          }
        }
        return total
      })
      await tryCount('aiToday', async () => { const s = await db.collection('aiUsage').where('day', '==', new Date().toISOString().slice(0, 10)).get(); return s.docs.reduce((n, d) => n + (d.data().count || 0), 0) })
      return res.json(out)
    }
    if (act === 'cleanup') {
      // ghosts = profiles whose login no longer exists (deleted from Firebase Authentication) and usernames pointing at nothing
      const apply = b.apply === true
      const users = (await db.collection('users').select('username', 'email').limit(5000).get()).docs
      const real = users.filter((d) => d.id.length >= 20) // skips built-in accounts such as the Amiko Team rooms owner
      const gone = new Map()
      for (let i = 0; i < real.length; i += 100) {
        const part = real.slice(i, i + 100)
        const r = await a.auth().getUsers(part.map((d) => ({ uid: d.id })))
        const missing = new Set(r.notFound.map((x) => x.uid))
        part.forEach((d) => { if (missing.has(d.id)) gone.set(d.id, d.data().username || d.data().email || d.id) })
      }
      const have = new Set(users.map((d) => d.id))
      const names = (await db.collection('usernames').limit(5000).get()).docs
      const staleNames = names.filter((d) => { const u = d.data().uid; return gone.has(u) || (u && String(u).length >= 20 && !have.has(u)) })
      if (apply) {
        for (const id of gone.keys()) {
          await db.recursiveDelete(db.doc(`users/${id}`))
          for (const col of ['emailIndex', 'phoneIndex']) {
            const q = await db.collection(col).where('uid', '==', id).get()
            await Promise.all(q.docs.map((d) => d.ref.delete()))
          }
        }
        await Promise.all(staleNames.map((d) => d.ref.delete()))
      }
      return res.json({ applied: apply, ghosts: gone.size, usernames: staleNames.length, sample: [...gone.values()].slice(0, 25) })
    }
    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Something went wrong' })
  }
}
